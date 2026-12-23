import type { Socket } from "../ports.ts";
import { encodeMessage, encodeStrip, parseDeviceMessage } from "./codec.ts";
import { changedStrips, encodePixels } from "./frame.ts";
import { linkProof, newNonce, sameProof } from "./proof.ts";
import {
  PROTOCOL_VERSION, STRIP_HEADER, formatFor, rowBytes,
  type AppMessage, type DeviceHello, type DeviceMessage,
} from "./messages.ts";

const REQUEST_MS = 10_000;
const SHOWN_MS = 15_000; // e-ink is slow
const PING_MS = 10_000;
const SILENCE_MS = 25_000;

export type DeniedReason = Extract<DeviceMessage, { t: "denied" }>["reason"];
export type DeviceStatusMessage = Extract<DeviceMessage, { t: "status" }>;
export type ButtonMessage = Extract<DeviceMessage, { t: "button" }>;
/** "superseded": a newer frame replaced it. "failed": not (reliably) on the panel. */
export type FrameResult = "shown" | "unchanged" | "superseded" | "failed";

/** The display refused a request; other rejections mean the link or a timeout. */
export class DeniedError extends Error {
  readonly reason: DeniedReason;
  constructor(reason: DeniedReason) {
    super(`The display refused: ${reason}`);
    this.name = "DeniedError";
    this.reason = reason;
  }
}

/** The one request awaiting an answer; `take` returns true once a message settles it. */
interface Request { take(msg: DeviceMessage): boolean; fail(error: Error): void }
interface Frame { pixels: Uint8Array; done(result: FrameResult): void }
interface Flight extends Frame { seq: number; error: boolean; stale: boolean; timer: ReturnType<typeof setTimeout> }

/** The app's side of one connection to a display. */
export class DeviceLink {
  hello: DeviceHello | null = null;
  authenticated = false;
  closed = false;
  onButton: (msg: ButtonMessage) => void = () => {};
  onStatus: (msg: DeviceStatusMessage) => void = () => {};
  onClose: (reason: string) => void = () => {};

  private readonly socket: Socket;
  private readonly greeted: Promise<DeviceHello>;
  private request: Request | null = null;
  private greet: Request | null = null;
  private confirmed: Uint8Array | null = null; // what the panel shows, if known
  private flight: Flight | null = null;
  private pending: Frame | null = null;
  private seq = 0;
  private silence: ReturnType<typeof setTimeout>;
  private readonly pinger: ReturnType<typeof setInterval>;

  constructor(socket: Socket) {
    this.socket = socket;
    this.greeted = this.expect<DeviceHello>((greet) => (this.greet = greet), (msg) => (msg.t === "hello" ? msg : undefined));
    this.greeted.catch(() => {}); // nobody has to ask for it
    this.silence = this.watchSilence();
    this.pinger = setInterval(() => this.send({ t: "ping" }), PING_MS);
    socket.onMessage = (data) => this.receive(data);
    socket.onClose = (reason) => this.shutdown(reason);
  }

  /** Resolves with the display's hello; rejects if none arrives or its protocol differs. */
  waitHello(): Promise<DeviceHello> {
    return this.greeted;
  }

  /** Proves we know `token`, and rejects a display that cannot prove the same. */
  async auth(token: string): Promise<void> {
    const { nonce: theirs } = this.hello ?? (await this.greeted);
    const nonce = newNonce();
    const expected = linkProof(token, "display", theirs, nonce);
    const genuine = await this.ask({ t: "auth", nonce, proof: linkProof(token, "app", theirs, nonce) }, (msg) => {
      if (msg.t !== "ready") return undefined;
      return (this.authenticated = msg.proof !== undefined && sameProof(msg.proof, expected));
    });
    if (genuine) return;
    this.close("the display could not prove who it is");
    throw new Error("A display answered that is not the one you paired");
  }

  /** Makes the display show a code; resolves with the seconds it stays valid. */
  startPairing(): Promise<number> {
    return this.ask({ t: "pair" }, (msg) => (msg.t === "pairing" ? msg.expires : undefined));
  }

  /** Resolves with the new token once the link is authenticated. */
  submitCode(code: string): Promise<string> {
    let token: string | null = null;
    const answer = this.ask({ t: "code", code }, (msg) => {
      if (msg.t === "paired") token = msg.token;
      if (msg.t !== "ready" || !token) return undefined;
      this.authenticated = true;
      return token;
    });
    // The display has stored the token once it says paired, so never lose it.
    return answer.catch((error: unknown) => {
      if (token) return token;
      throw error;
    });
  }

  /** RGBA or an already encoded frame. Only one is in flight; only the newest waits behind it. */
  sendFrame(data: Uint8ClampedArray | Uint8Array): Promise<FrameResult> {
    const panel = this.hello;
    if (this.closed || !this.authenticated || !panel) return Promise.resolve("failed");
    const encodedSize = rowBytes(panel.w, formatFor(panel)) * panel.h;
    let pixels: Uint8Array;
    if (data.length === encodedSize) pixels = new Uint8Array(data);
    else if (data.length === panel.w * panel.h * 4) pixels = encodePixels(data, panel);
    else return Promise.reject(new RangeError("frame: size does not match the panel"));
    return new Promise((done) => {
      if (!this.flight) return this.transmit({ pixels, done });
      this.pending?.done("superseded");
      this.pending = { pixels, done };
    });
  }

  /** Forget what the panel shows, so the next frame is sent whole. */
  invalidate(): void {
    this.confirmed = null;
    if (this.flight) this.flight.stale = true;
  }

  setBrightness(value: number): void {
    this.send({ t: "brightness", value });
  }

  identify(): void {
    this.invalidate(); // the display draws over our picture
    this.send({ t: "identify" });
  }

  unpair(): void {
    this.send({ t: "unpair" });
  }

  close(reason = "closed"): void {
    if (this.closed) return;
    this.shutdown(reason);
    this.socket.close();
  }

  private shutdown(reason: string): void {
    if (this.closed) return;
    this.closed = true;
    this.authenticated = false;
    clearTimeout(this.silence);
    clearInterval(this.pinger);
    const error = new Error(`Connection closed: ${reason}`);
    this.greet?.fail(error);
    this.request?.fail(error);
    if (this.flight) clearTimeout(this.flight.timer);
    this.flight?.done("failed");
    this.pending?.done("failed");
    this.flight = this.pending = null;
    this.onClose(reason);
  }

  private watchSilence(): ReturnType<typeof setTimeout> {
    return setTimeout(() => this.close("no answer from the display"), SILENCE_MS);
  }

  private write(data: string | Uint8Array): void {
    if (this.closed) return;
    try {
      this.socket.send(data);
    } catch {
      this.close("send failed");
    }
  }

  private send(msg: AppMessage): void {
    this.write(encodeMessage(msg));
  }

  /** A promise settled by a matching message, a refusal, a close or the timeout. */
  private expect<T>(hold: (request: Request | null) => void, match: (msg: DeviceMessage) => T | undefined): Promise<T> {
    return new Promise((resolve, reject) => {
      const end = () => {
        clearTimeout(timer);
        hold(null);
      };
      const fail = (error: Error) => {
        end();
        reject(error);
      };
      const timer = setTimeout(() => fail(new Error("The display did not answer in time")), REQUEST_MS);
      hold({
        fail,
        take: (msg) => {
          const value = match(msg);
          if (value === undefined) return false;
          end();
          resolve(value);
          return true;
        },
      });
    });
  }

  private ask<T>(msg: AppMessage, match: (msg: DeviceMessage) => T | undefined): Promise<T> {
    if (this.closed) return Promise.reject(new Error("Connection closed"));
    if (this.request) return Promise.reject(new Error("Another request is still waiting"));
    const answer = this.expect<T>((request) => (this.request = request), match);
    this.send(msg);
    return answer;
  }

  private receive(data: string): void {
    if (this.closed) return;
    clearTimeout(this.silence);
    this.silence = this.watchSilence();
    const msg = parseDeviceMessage(data);
    if (!msg) return;
    if (msg.t === "hello") return this.welcome(msg);
    if (msg.t === "denied") return this.request?.fail(new DeniedError(msg.reason));
    else if (msg.t === "shown") return this.shown(msg.seq);
    else if (msg.t === "button") return this.onButton(msg);
    else if (msg.t === "status") return this.onStatus(msg);
    else if (msg.t === "error") {
      if (this.flight) this.flight.error = true;
      return;
    }
    this.request?.take(msg);
  }

  private welcome(hello: DeviceHello): void {
    let problem: string | null = null;
    if (hello.v !== PROTOCOL_VERSION) problem = `unsupported protocol version ${hello.v}`;
    else if (STRIP_HEADER + rowBytes(hello.w, formatFor(hello)) > hello.maxStrip) problem = "display buffer is smaller than one row";
    if (problem) return this.close(problem);
    this.hello = hello;
    this.greet?.take(hello);
  }

  private transmit(frame: Frame): void {
    const panel = this.hello!;
    const strips = changedStrips(this.confirmed, frame.pixels, panel, this.seq, panel.maxStrip);
    if (strips.length === 0) return frame.done("unchanged");
    const timer = setTimeout(() => this.close("the display did not show the frame"), SHOWN_MS);
    this.flight = { ...frame, seq: this.seq, error: false, stale: false, timer };
    this.seq = (this.seq + 1) & 0xffff;
    for (const strip of strips) this.write(encodeStrip(strip));
  }

  private shown(seq: number): void {
    const flight = this.flight;
    if (!flight || flight.seq !== seq) return;
    clearTimeout(flight.timer);
    this.flight = null;
    this.confirmed = flight.error || flight.stale ? null : flight.pixels;
    flight.done(flight.error ? "failed" : "shown");
    const next = this.pending;
    this.pending = null;
    if (next) this.transmit(next);
  }
}
