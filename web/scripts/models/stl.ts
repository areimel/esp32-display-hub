// STL parsing: binary and ASCII. Pure: bytes in, a triangle soup out.

/** Triangle soup: 9 floats per triangle (three xyz vertices), in file units. */
export type Soup = Float32Array;

const HEADER = 84;
const TRI_BYTES = 50;

/** A file is binary when its size is exactly header + 50 bytes per triangle.
 * The header of a binary file may start with "solid", so the text is no proof. */
export function isBinaryStl(buf: Uint8Array): boolean {
  if (buf.length < HEADER) return false;
  const count = new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(80, true);
  return buf.length === HEADER + count * TRI_BYTES;
}

export function parseBinaryStl(buf: Uint8Array): Soup {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const count = view.getUint32(80, true);
  if (buf.length < HEADER + count * TRI_BYTES) throw new Error("binary STL is truncated");
  const out = new Float32Array(count * 9);
  for (let t = 0; t < count; t++) {
    const base = HEADER + t * TRI_BYTES + 12; // skip the stored normal
    for (let i = 0; i < 9; i++) out[t * 9 + i] = view.getFloat32(base + i * 4, true);
  }
  return out;
}

export function parseAsciiStl(text: string): Soup {
  const nums: number[] = [];
  const re = /^\s*vertex\s+(\S+)\s+(\S+)\s+(\S+)/gim;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    for (let i = 1; i <= 3; i++) {
      const v = Number(m[i]);
      if (!Number.isFinite(v)) throw new Error(`ASCII STL: bad number "${m[i]}"`);
      nums.push(v);
    }
  }
  if (nums.length === 0 || nums.length % 9 !== 0) throw new Error("ASCII STL: no complete triangles");
  return Float32Array.from(nums);
}

export function parseStl(buf: Uint8Array): Soup {
  return isBinaryStl(buf) ? parseBinaryStl(buf) : parseAsciiStl(new TextDecoder().decode(buf));
}
