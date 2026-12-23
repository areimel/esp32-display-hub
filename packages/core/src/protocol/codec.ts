import {
  STRIP_HEADER, STRIP_LAST, STRIP_TYPE, appMessageSchema, deviceMessageSchema, rowBytes,
  type AppMessage, type DeviceMessage, type PixelFormat, type Strip,
} from "./messages.ts";

type Schema<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

function parse<T>(schema: Schema<T>, text: string): T | null {
  try {
    const result = schema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export const parseDeviceMessage = (text: string): DeviceMessage | null => parse<DeviceMessage>(deviceMessageSchema, text);
export const parseAppMessage = (text: string): AppMessage | null => parse<AppMessage>(appMessageSchema, text);
export const encodeMessage = (msg: AppMessage | DeviceMessage): string => JSON.stringify(msg);

export function encodeStrip(strip: Strip): Uint8Array {
  const out = new Uint8Array(STRIP_HEADER + strip.pixels.length);
  const view = new DataView(out.buffer);
  view.setUint8(0, STRIP_TYPE);
  view.setUint8(1, strip.last ? STRIP_LAST : 0);
  view.setUint16(2, strip.seq, true);
  view.setUint16(4, strip.y, true);
  view.setUint16(6, strip.rows, true);
  out.set(strip.pixels, STRIP_HEADER);
  return out;
}

/** `pixels` in the result is a view into `bytes`. */
export function decodeStrip(bytes: Uint8Array, panel: { w: number; h: number }, format: PixelFormat): Strip | { error: string } {
  if (bytes.length < STRIP_HEADER) return { error: "strip: too short" };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint8(0) !== STRIP_TYPE) return { error: "strip: unknown type" };
  const y = view.getUint16(4, true);
  const rows = view.getUint16(6, true);
  if (rows === 0 || y + rows > panel.h) return { error: "strip: bad rows" };
  const pixels = bytes.subarray(STRIP_HEADER);
  if (pixels.length !== rows * rowBytes(panel.w, format)) return { error: "strip: bad size" };
  return { seq: view.getUint16(2, true), y, rows, last: (view.getUint8(1) & STRIP_LAST) !== 0, pixels };
}
