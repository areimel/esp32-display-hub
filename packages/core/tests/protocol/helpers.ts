import { readFileSync } from "node:fs";
import type { Socket } from "../../src/ports.ts";
import type { Panel } from "../../src/model/library.ts";

export const vectors = JSON.parse(readFileSync(new URL("../../protocol-vectors.json", import.meta.url), "utf8")) as {
  deviceMessages: { t: string }[];
  appMessages: { t: string }[];
  badAppMessages: string[];
  rgb565: { rgb: [number, number, number]; hex: string }[];
  mono1: { width: number; white: number[]; hex: string }[];
  strips: { name: string; w: number; h: number; format: string; seq: number; y: number; rows: number; last: boolean; hex: string }[];
  proof: { token: string; displayNonce: string; appNonce: string; app: string; display: string };
  badStrips: { name: string; w: number; h: number; format: string; hex: string }[];
};

export const toHex = (bytes: Uint8Array): string => Buffer.from(bytes).toString("hex");
export const fromHex = (hex: string): Uint8Array => new Uint8Array(Buffer.from(hex, "hex"));

export const panel = (w: number, h: number, mono = false): Panel => ({ w, h, mono, round: false });

/** Opaque RGBA filled per pixel with a grey level or a colour. */
export function image(p: Panel, at: (x: number, y: number) => number | [number, number, number]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(p.w * p.h * 4);
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      const v = at(x, y);
      out.set(typeof v === "number" ? [v, v, v, 255] : [...v, 255], (y * p.w + x) * 4);
    }
  }
  return out;
}

export class FakeSocket implements Socket {
  sent: (string | Uint8Array)[] = [];
  closed = false;
  onMessage: (data: string) => void = () => {};
  onClose: (reason: string) => void = () => {};

  send(data: string | Uint8Array): void {
    this.sent.push(data);
  }
  close(): void {
    this.closed = true;
  }
  receive(msg: object): void {
    this.onMessage(JSON.stringify(msg));
  }
  get messages(): { t: string }[] {
    return this.sent.filter((d) => typeof d === "string").map((d) => JSON.parse(d) as { t: string });
  }
  get strips(): Uint8Array[] {
    return this.sent.filter((d) => typeof d !== "string");
  }
}
