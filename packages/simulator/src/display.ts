import { randomBytes } from "node:crypto";
import { EventEmitter, once } from "node:events";
import type { IncomingMessage } from "node:http";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import {
  encodeMessage, linkProof, newNonce, parseAppMessage, sameProof, PROTOCOL_VERSION, STRIP_HEADER, WS_PATH,
  type AppMessage, type DeviceMessage, type GestureName, type Panel,
} from "@display-hub/core";
import { advertise } from "./advertise.ts";
import { FrameBuffer } from "./framebuffer.ts";
import { Pairing, PAIR_SECONDS } from "./pairing.ts";

export const MAX_STRIP = 8192;

export interface DisplayOptions {
  id: string;
  model: string;
  panel: Panel;
  buttons?: number;
  battery?: boolean;
  port?: number;
  host?: string;
  /** Fixed pairing code, for tests. */
  code?: string;
  /** Start already paired. */
  token?: string;
  advertise?: boolean;
  shownDelayMs?: number;
  /** Shorter timings, for tests. */
  pairingMs?: number;
  statusMs?: number;
}

export interface DisplayState {
  id: string;
  model: string;
  panel: Panel;
  buttons: number;
  port: number;
  paired: boolean;
  connected: boolean;
  pairingCode: string | null;
  brightness: number;
  identifying: boolean;
  frames: number;
  lastFault: string | null;
}

export interface Snapshot { rgba: Uint8ClampedArray; w: number; h: number; frames: number }

interface DisplayEvents {
  frame: [seq: number];
  code: [code: string | null];
  state: [state: DisplayState];
  /** Something the app did wrong. Not named "error", which throws when unheard. */
  fault: [message: string];
}

export class VirtualDisplay extends EventEmitter<DisplayEvents> {
  readonly id: string;
  readonly model: string;
  readonly panel: Panel;
  readonly buttons: number;
  private server: WebSocketServer | null = null;
  private unadvertise: (() => Promise<void>) | null = null;
  private readonly buffer: FrameBuffer;
  private readonly pairing: Pairing<WebSocket>;
  private secret: string | null;
  private app: WebSocket | null = null;
  private readonly nonces = new WeakMap<WebSocket, string>();
  private firstFrame = true;
  private readonly timers = new Set<NodeJS.Timeout>();
  private statusTimer: NodeJS.Timeout | undefined;
  private identifyTimer: NodeJS.Timeout | undefined;
  private frames = 0;
  private brightness = 128;
  private lastFault: string | null = null;

  constructor(private readonly options: DisplayOptions) {
    super();
    this.id = options.id;
    this.model = options.model;
    this.panel = options.panel;
    this.buttons = options.buttons ?? 2;
    this.secret = options.token ?? null;
    this.buffer = new FrameBuffer(options.panel);
    this.pairing = new Pairing(
      { code: options.code, expiryMs: options.pairingMs },
      () => {
        this.emit("code", this.pairing.code);
        this.changed();
      },
      (link) => this.send(link, { t: "denied", reason: "expired" }),
    );
  }

  get port(): number {
    const address = this.server?.address();
    return typeof address === "object" && address ? address.port : 0;
  }

  get token(): string | null {
    return this.secret;
  }

  get state(): DisplayState {
    return {
      id: this.id, model: this.model, panel: this.panel, buttons: this.buttons, port: this.port,
      paired: this.secret !== null, connected: this.app !== null, pairingCode: this.pairing.code,
      brightness: this.brightness, identifying: this.identifyTimer !== undefined,
      frames: this.frames, lastFault: this.lastFault,
    };
  }

  snapshot(): Snapshot {
    return { rgba: this.buffer.rgba(), w: this.panel.w, h: this.panel.h, frames: this.frames };
  }

  async start(): Promise<void> {
    if (this.server) return;
    // Oversized strips must reach us to be answered, so ws allows more than maxStrip.
    const server = new WebSocketServer({ port: this.options.port ?? 0, host: this.options.host, path: WS_PATH, maxPayload: MAX_STRIP * 4,
      verifyClient: ({ req }: { req: IncomingMessage }) => req.headers.origin === undefined, // no web pages
    });
    await once(server, "listening");
    server.on("connection", (link) => this.accept(link));
    this.server = server;
    if (this.options.advertise) this.unadvertise = advertise(this);
  }

  async stop(): Promise<void> {
    const server = this.server;
    if (!server) return;
    this.server = null;
    this.pairing.cancel();
    this.release();
    clearTimeout(this.identifyTimer);
    this.identifyTimer = undefined;
    for (const link of server.clients) link.terminate();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await this.unadvertise?.();
    this.unadvertise = null;
  }

  /** Sends a gesture to the app; false when no app is listening. */
  press(button: number, gesture: GestureName): boolean {
    if (!Number.isInteger(button) || button < 0 || button >= this.buttons) throw new RangeError(`no button ${button}`);
    if (!this.app) return false;
    this.send(this.app, { t: "button", i: button, g: gesture });
    return true;
  }

  /** What holding the buttons during start does on hardware: forget the app. */
  reset(): void {
    this.secret = null;
    this.pairing.cancel();
    const app = this.app;
    this.release();
    app?.close();
    this.changed();
  }

  private changed(): void {
    this.emit("state", this.state);
  }

  private fault(link: WebSocket | null, message: string): void {
    this.lastFault = message;
    if (link) this.send(link, { t: "error", msg: message });
    this.emit("fault", message);
    this.changed();
  }

  private send(link: WebSocket, message: DeviceMessage): void {
    if (link.readyState === WebSocket.OPEN) link.send(encodeMessage(message));
  }

  private accept(link: WebSocket): void {
    link.on("message", (data, isBinary) => this.receive(link, data, isBinary));
    link.on("error", (error) => this.fault(null, `socket: ${error.message}`));
    link.on("close", () => {
      this.pairing.cancel(link);
      if (this.app !== link) return;
      this.release();
      this.changed();
    });
    const { id, model, panel, buttons } = this;
    const nonce = newNonce();
    this.nonces.set(link, nonce);
    this.send(link, { t: "hello", v: PROTOCOL_VERSION, id, model, fw: "sim", ...panel, buttons, paired: this.secret !== null, maxStrip: MAX_STRIP, nonce });
  }

  private receive(link: WebSocket, data: RawData, isBinary: boolean): void {
    const bytes = data as Buffer;
    if (isBinary) {
      if (link !== this.app) return this.send(link, { t: "denied", reason: "auth" });
      return this.strip(link, bytes);
    }
    const message = parseAppMessage(bytes.toString("utf8"));
    if (message) this.handle(link, message);
  }

  private handle(link: WebSocket, message: AppMessage): void {
    switch (message.t) {
      case "ping":
        return this.send(link, { t: "pong" });
      case "pair":
        if (this.secret !== null) return this.send(link, { t: "denied", reason: "paired" });
        if (!this.pairing.start(link)) return this.send(link, { t: "denied", reason: "busy" });
        return this.send(link, { t: "pairing", expires: PAIR_SECONDS });
      case "code": {
        const result = this.pairing.check(link, message.code);
        if (result !== "ok") return this.send(link, { t: "denied", reason: result });
        this.secret = randomBytes(16).toString("hex");
        this.send(link, { t: "paired", token: this.secret });
        return this.promote(link);
      }
      case "auth": {
        const nonce = this.nonces.get(link)!;
        const proof = (who: "app" | "display") => linkProof(this.secret!, who, nonce, message.nonce);
        if (this.secret === null || !sameProof(message.proof, proof("app"))) return this.send(link, { t: "denied", reason: "token" });
        return this.promote(link, proof("display"));
      }
    }
    if (link !== this.app) return this.send(link, { t: "denied", reason: "auth" });
    switch (message.t) {
      case "brightness":
        this.brightness = message.value;
        break;
      case "identify":
        clearTimeout(this.identifyTimer);
        this.identifyTimer = setTimeout(() => {
          this.identifyTimer = undefined;
          this.changed();
        }, 2000);
        break;
      case "unpair":
        return this.reset();
    }
    this.changed();
  }

  /** Newest authenticated app wins. */
  private promote(link: WebSocket, proof?: string): void {
    const older = this.app;
    if (older !== link) {
      this.release();
      this.app = link;
      older?.close();
      this.firstFrame = true;
      this.buffer.forgetWritten();
      this.statusTimer = setInterval(() => this.status(link), this.options.statusMs ?? 30_000);
    }
    this.send(link, { t: "ready", proof });
    this.status(link);
    this.changed();
  }

  /** Drops the current app and everything still owed to it. */
  private release(): void {
    this.app = null;
    clearInterval(this.statusTimer);
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }

  private status(link: WebSocket): void {
    this.send(link, { t: "status", battery: this.options.battery ? 87 : -1, charging: false, rssi: -55 });
  }

  private strip(link: WebSocket, bytes: Buffer): void {
    if (bytes.length > MAX_STRIP || bytes.length < STRIP_HEADER) return this.fault(link, "strip: bad size");
    const strip = this.buffer.write(bytes);
    if ("error" in strip) return this.fault(link, strip.error);
    if (!strip.last) return;
    // Still answered with `shown`, or the app would wait for ever.
    if (this.firstFrame && this.buffer.missingRows > 0) {
      this.fault(link, `frame: first frame left ${this.buffer.missingRows} rows unwritten`);
    }
    this.firstFrame = false;
    const show = () => {
      this.frames++;
      this.send(link, { t: "shown", seq: strip.seq });
      this.emit("frame", strip.seq);
      this.changed();
    };
    if (!this.options.shownDelayMs) return show();
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      show();
    }, this.options.shownDelayMs);
    this.timers.add(timer);
  }
}
