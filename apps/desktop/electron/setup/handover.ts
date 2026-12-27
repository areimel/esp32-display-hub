// The sector an install writes a WiFi network into, for the firmware to take at its next boot.
// Format: docs/superpowers/specs/2026-12-27-wifi-at-flash-design.md
import { crc32 } from "node:zlib";

export const HANDOVER_BYTES = 0x1000;

/** The whole sector. The name and password are checked before they get here. */
export function encodeHandover(ssid: string, password: string): Uint8Array {
  const name = Buffer.from(ssid);
  const secret = Buffer.from(password);
  const body = Buffer.concat([Buffer.from("DHUBWIFI"), Buffer.from([1, name.length, secret.length, 0]), name, secret]);
  const sector = Buffer.alloc(HANDOVER_BYTES, 0xff);
  body.copy(sector);
  sector.writeUInt32LE(crc32(body), body.length);
  return new Uint8Array(sector);
}
