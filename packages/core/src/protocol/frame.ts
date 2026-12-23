import type { Panel } from "../model/library.ts";
import { STRIP_HEADER, formatFor, rowBytes, type Strip } from "./messages.ts";

/** Luma at or beyond these is drawn solid, so flat backgrounds and text never speckle. */
const NEAR_BLACK = 48;
const NEAR_WHITE = 208;
/** Unchanged rows worth resending to avoid starting another strip. */
const MERGE_GAP = 4;

function encodeRgb565(rgba: Uint8ClampedArray | Uint8Array, count: number): Uint8Array {
  const out = new Uint8Array(count * 2);
  for (let i = 0, s = 0, d = 0; i < count; i++, s += 4) {
    const g = rgba[s + 1]!;
    out[d++] = (rgba[s]! & 0xf8) | (g >> 5);
    out[d++] = ((g << 3) & 0xe0) | (rgba[s + 2]! >> 3);
  }
  return out;
}

/** An anti-aliased edge sits between solid black and solid white; dithering it would blur text. */
function isEdge(luma: Uint8Array, x: number, y: number, w: number, h: number): boolean {
  let dark = false;
  let light = false;
  for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
    for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
      const v = luma[ny * w + nx]!;
      if (v <= NEAR_BLACK) dark = true;
      else if (v >= NEAR_WHITE) light = true;
    }
  }
  return dark && light;
}

/** Threshold solid and edge pixels; Floyd-Steinberg only the genuinely mid-tone ones. */
function encodeMono(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Uint8Array {
  const luma = new Uint8Array(w * h);
  for (let i = 0, s = 0; i < luma.length; i++, s += 4) {
    luma[i] = (rgba[s]! * 77 + rgba[s + 1]! * 150 + rgba[s + 2]! * 29) >> 8;
  }
  const stride = rowBytes(w, "mono1");
  const out = new Uint8Array(stride * h);
  // One spare slot at each end saves bounds checks.
  let error = new Float32Array(w + 2);
  let below = new Float32Array(w + 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = luma[y * w + x]!;
      let white = v >= 128;
      if (v > NEAR_BLACK && v < NEAR_WHITE && !isEdge(luma, x, y, w, h)) {
        const want = v + error[x + 1]!;
        white = want >= 128;
        const rest = (want - (white ? 255 : 0)) / 16;
        error[x + 2]! += rest * 7;
        below[x]! += rest * 3;
        below[x + 1]! += rest * 5;
        below[x + 2]! += rest;
      }
      if (white) out[y * stride + (x >> 3)]! |= 0x80 >> (x & 7);
    }
    [error, below] = [below, error.fill(0)];
  }
  return out;
}

/** A whole frame in the panel's pixel format. Alpha is ignored: frames are drawn opaque. */
export function encodePixels(rgba: Uint8ClampedArray | Uint8Array, panel: Panel): Uint8Array {
  if (rgba.length !== panel.w * panel.h * 4) throw new RangeError("frame: bad RGBA size");
  return panel.mono ? encodeMono(rgba, panel.w, panel.h) : encodeRgb565(rgba, panel.w * panel.h);
}

/** An encoded frame back to RGBA, for simulators. */
export function decodePixels(bytes: Uint8Array, panel: Panel): Uint8ClampedArray {
  const { w, h, mono } = panel;
  const stride = rowBytes(w, formatFor(panel));
  if (bytes.length !== stride * h) throw new RangeError("frame: bad encoded size");
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, d = 0; y < h; y++) {
    for (let x = 0; x < w; x++, d += 4) {
      if (mono) {
        const v = bytes[y * stride + (x >> 3)]! & (0x80 >> (x & 7)) ? 255 : 0;
        out.fill(v, d, d + 3);
      } else {
        const p = (bytes[y * stride + x * 2]! << 8) | bytes[y * stride + x * 2 + 1]!;
        const r = p >> 11;
        const g = (p >> 5) & 0x3f;
        const b = p & 0x1f;
        out[d] = (r << 3) | (r >> 2);
        out[d + 1] = (g << 2) | (g >> 4);
        out[d + 2] = (b << 3) | (b >> 2);
      }
      out[d + 3] = 255;
    }
  }
  return out;
}

function rowChanged(prev: Uint8Array, next: Uint8Array, start: number, end: number): boolean {
  for (let i = start; i < end; i++) if (prev[i] !== next[i]) return true;
  return false;
}

/** Changed rows as [start, end) runs, joined across small gaps. */
function changedRuns(prev: Uint8Array | null, next: Uint8Array, stride: number, h: number): [number, number][] {
  if (prev?.length !== next.length) return [[0, h]];
  const runs: [number, number][] = [];
  for (let y = 0; y < h; y++) {
    if (!rowChanged(prev, next, y * stride, (y + 1) * stride)) continue;
    const run = runs.at(-1);
    if (run && y - run[1] <= MERGE_GAP) run[1] = y + 1;
    else runs.push([y, y + 1]);
  }
  return runs;
}

/** Strips that turn `prev` into `next`; `prev` null sends everything. Pixels are views into `next`. */
export function changedStrips(
  prev: Uint8Array | null, next: Uint8Array, panel: Panel, seq: number, maxStrip: number,
): Strip[] {
  const stride = rowBytes(panel.w, formatFor(panel));
  const maxRows = Math.floor((maxStrip - STRIP_HEADER) / stride);
  if (maxRows < 1) throw new RangeError("frame: maxStrip cannot hold one row");
  const strips: Strip[] = [];
  for (const [start, end] of changedRuns(prev, next, stride, panel.h)) {
    for (let y = start; y < end; y += maxRows) {
      const rows = Math.min(maxRows, end - y);
      strips.push({ seq, y, rows, last: false, pixels: next.subarray(y * stride, (y + rows) * stride) });
    }
  }
  const last = strips.at(-1);
  if (last) last.last = true;
  return strips;
}
