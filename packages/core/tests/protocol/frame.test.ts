import { describe, expect, it } from "vitest";
import { changedStrips, decodePixels, encodePixels } from "../../src/protocol/frame.ts";
import { image, panel, toHex, vectors } from "./helpers.ts";

const whites = (bytes: Uint8Array) => bytes.reduce((n, b) => n + b.toString(2).replaceAll("0", "").length, 0);

describe("pixels", () => {
  it.each(vectors.rgb565)("rgb565 $hex", ({ rgb, hex }) => {
    expect(toHex(encodePixels(image(panel(1, 1), () => rgb), panel(1, 1)))).toBe(hex);
  });

  it.each(vectors.mono1)("mono1 $hex", ({ width, white, hex }) => {
    const p = panel(width, 1, true);
    expect(toHex(encodePixels(image(p, (x) => (white[x] ? 255 : 0)), p))).toBe(hex);
  });

  it.each([false, true])("decode then encode is stable (mono %s)", (mono) => {
    const p = panel(13, 7, mono);
    const first = encodePixels(image(p, (x, y) => [x * 19, y * 36, (x + y) * 12]), p);
    expect(encodePixels(decodePixels(first, p), p)).toEqual(first);
  });

  it("decodes full white as full white", () => {
    const p = panel(2, 1);
    expect([...decodePixels(new Uint8Array([255, 255, 255, 255]), p)]).toEqual(Array(8).fill(255));
  });

  it("rejects wrong sizes", () => {
    expect(() => encodePixels(new Uint8Array(3), panel(2, 2))).toThrow(RangeError);
    expect(() => decodePixels(new Uint8Array(3), panel(2, 2))).toThrow(RangeError);
  });
});

describe("mono dithering", () => {
  const p = panel(64, 64, true);
  const encode = (at: (x: number, y: number) => number) => encodePixels(image(p, at), p);

  it("keeps near-black and near-white solid", () => {
    expect(whites(encode(() => 40))).toBe(0);
    expect(whites(encode(() => 215))).toBe(64 * 64);
  });

  it.each([80, 128, 180])("preserves the tone of grey %i", (grey) => {
    expect(whites(encode(() => grey)) / (64 * 64)).toBeCloseTo(grey / 255, 1);
  });

  it.each([[100, 0], [160, 255]])("thresholds a 1 px anti-aliased edge of grey %i", (grey, expected) => {
    const out = decodePixels(encode((x) => (x < 32 ? 0 : x === 32 ? grey : 255)), p);
    for (let y = 0; y < 64; y++) expect(out[(y * 64 + 32) * 4]).toBe(expected);
  });
});

describe("changedStrips", () => {
  const p = panel(4, 40); // 8 bytes per row
  const blank = () => new Uint8Array(8 * 40);
  const touched = (...rows: number[]) => {
    const frame = blank();
    for (const y of rows) frame[y * 8 + 7] = 1;
    return frame;
  };
  const spans = (next: Uint8Array, maxStrip = 8192, prev: Uint8Array | null = blank()) =>
    changedStrips(prev, next, p, 7, maxStrip).map((s) => [s.y, s.rows, s.last]);

  it("sends nothing when nothing changed", () => expect(spans(blank())).toEqual([]));
  it("sends the whole frame without a previous one", () => expect(spans(blank(), 8192, null)).toEqual([[0, 40, true]]));
  it("handles the first and last rows", () => expect(spans(touched(0, 39))).toEqual([[0, 1, false], [39, 1, true]]));
  it("merges runs separated by few rows", () => {
    expect(spans(touched(2, 7))).toEqual([[2, 6, true]]);
    expect(spans(touched(2, 8))).toEqual([[2, 1, false], [8, 1, true]]);
  });
  it("splits to fit maxStrip, header included", () => {
    expect(spans(blank(), 8 + 8 * 16, null)).toEqual([[0, 16, false], [16, 16, false], [32, 8, true]]);
    expect(spans(blank(), 7 + 8 * 16, null)[0]).toEqual([0, 15, false]);
  });
  it("carries the changed pixels and seq", () => {
    const [strip] = changedStrips(blank(), touched(5), p, 7, 8192);
    expect(strip).toMatchObject({ seq: 7, y: 5 });
    expect(strip!.pixels).toEqual(touched(5).subarray(40, 48));
  });
  it("throws when one row cannot fit", () => expect(() => spans(touched(1), 15)).toThrow(RangeError));
});
