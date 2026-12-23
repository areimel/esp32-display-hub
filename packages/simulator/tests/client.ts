import { once } from "node:events";
import { afterEach } from "vitest";
import { WebSocket } from "ws";
import { encodeStrip, linkProof, parseDeviceMessage, type AppMessage, type DeviceMessage, type Panel, type Strip } from "@display-hub/core";
import { VirtualDisplay, type DisplayOptions } from "../src/display.ts";

export const panel: Panel = { w: 32, h: 32, round: false, mono: false };
export const TOKEN = "00112233445566778899aabbccddeeff";

const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

export async function startDisplay(options: Partial<DisplayOptions> = {}): Promise<VirtualDisplay> {
  const display = new VirtualDisplay({ id: "02d15b0000ff", model: "Test", panel, host: "127.0.0.1", ...options });
  await display.start();
  cleanups.push(() => display.stop());
  return display;
}

/** A bare app: what it sends is raw, what it receives is queued. */
export class Client {
  private readonly queue: DeviceMessage[] = [];
  private waiting: ((message: DeviceMessage) => void) | null = null;
  readonly closed: Promise<unknown>;

  private constructor(readonly socket: WebSocket) {
    this.closed = once(socket, "close");
    socket.on("message", (data) => {
      const message = parseDeviceMessage(String(data))!;
      if (this.waiting) this.waiting(message);
      else this.queue.push(message);
    });
  }

  static async open(display: VirtualDisplay): Promise<Client> {
    const socket = new WebSocket(`ws://127.0.0.1:${display.port}/ws`);
    const client = new Client(socket);
    cleanups.push(() => socket.terminate());
    await once(socket, "open");
    return client;
  }

  /** Past hello, authenticated with TOKEN, ready and status consumed. */
  static async authed(display: VirtualDisplay): Promise<Client> {
    const client = await Client.open(display);
    client.auth(await client.next());
    await client.next();
    await client.next();
    return client;
  }

  auth(hello: DeviceMessage, token = TOKEN): void {
    if (hello.t !== "hello") throw new Error("expected hello");
    const nonce = "a".repeat(32);
    this.send({ t: "auth", nonce, proof: linkProof(token, "app", hello.nonce, nonce) });
  }

  next(): Promise<DeviceMessage> {
    const queued = this.queue.shift();
    if (queued) return Promise.resolve(queued);
    return new Promise((resolve) => {
      this.waiting = (message) => {
        this.waiting = null;
        resolve(message);
      };
    });
  }

  send(message: AppMessage): void {
    this.socket.send(JSON.stringify(message));
  }

  /** A strip of one colour; `color` is the rgb565 value. */
  strip(y: number, rows: number, color: number, extra: Partial<Strip> = {}): void {
    const pixels = new Uint8Array(rows * panel.w * 2);
    for (let i = 0; i < pixels.length; i += 2) pixels.set([color >> 8, color & 0xff], i);
    this.socket.send(encodeStrip({ seq: 1, y, rows, last: true, pixels, ...extra }));
  }

  /** Answer to a ping: proves nothing else is queued ahead of it. */
  async quiet(): Promise<DeviceMessage> {
    this.send({ t: "ping" });
    return this.next();
  }
}
