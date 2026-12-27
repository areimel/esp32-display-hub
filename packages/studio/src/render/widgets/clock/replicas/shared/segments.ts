// LCD characters as slanted segments with pointed ends: 7-segment digits, and a 14-segment cell for letters.
import type { Painter } from "../../../../painter.ts";

type Point = readonly [number, number];
// Points of a cell, as shares of its width and height.
const TL: Point = [0, 0], TC: Point = [0.5, 0], TR: Point = [1, 0];
const ML: Point = [0, 0.5], MC: Point = [0.5, 0.5], MR: Point = [1, 0.5];
const BL: Point = [0, 1], BC: Point = [0.5, 1], BR: Point = [1, 1];

/** a-g as on a digit, g also as halves (n, o), then the centre verticals (i, l) and diagonals (h, j, k, m). */
const SEGMENTS: Record<string, readonly [Point, Point]> = {
  a: [TL, TR], b: [TR, MR], c: [MR, BR], d: [BL, BR], e: [ML, BL], f: [TL, ML], g: [ML, MR],
  n: [ML, MC], o: [MC, MR], i: [TC, MC], l: [MC, BC], h: [TL, MC], j: [TR, MC], k: [BL, MC], m: [BR, MC],
};

const GLYPHS: Record<string, string> = {
  "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg",
  "-": "g", A: "abcefno", B: "abcdilo", C: "afed", D: "abcdil", E: "afedno", F: "afeno", G: "afedco", H: "febcno", I: "adil", J: "bcde",
  K: "fenjm", L: "fed", M: "febchj", N: "febchm", O: "abcdef", P: "abfeno", Q: "abcdefm", R: "abfenom", S: "afnocd", T: "ail",
  U: "febcd", V: "fekj", W: "febckm", X: "hjkm", Y: "hjl", Z: "ajkd",
};

/** Whether every character of `text` has a glyph. */
export const lcdKnows = (text: string): boolean => [...text].every((ch) => ch === ":" || ch in GLYPHS);

const SLANT = 0.1;
const SPACING = 0.15;
const widthOf = (ch: string): number => (ch === ":" ? 0.14 : ch === "-" ? 0.5 : ch >= "A" ? 0.56 : 0.48);

/** Width of `text` at cap height `cap`, slant included. */
export const lcdWidth = (text: string, cap: number): number =>
  cap * ([...text].reduce((sum, ch) => sum + widthOf(ch) + SPACING, 0) - SPACING + SLANT);

/** Draw `text` with its left edge at `x` and its top at `y`. Unknown characters leave a blank cell. */
export function lcdText(p: Painter, text: string, x: number, y: number, cap: number, color: string): void {
  if (!(cap > 0)) return;
  const t = Math.max(cap * 0.14, Math.min(1.7, cap * 0.2)); // stroke
  const gap = cap >= 16 ? Math.max(0.4, cap * 0.012) : 0;
  const lean = (px: number, py: number): [number, number] => [px + (cap - (py - y)) * SLANT, py];

  let left = x;
  for (const ch of text) {
    const w = cap * widthOf(ch);
    if (ch === ":") {
      for (const at of [0.3, 0.7]) {
        const top = y + cap * at - t / 2;
        p.polygon([lean(left, top), lean(left + w, top), lean(left + w, top + t), lean(left, top + t)], color);
      }
    }
    const place = ([u, v]: Point): Point => [left + t / 2 + u * (w - t), y + t / 2 + v * (cap - t)];
    for (const name of GLYPHS[ch] ?? "") {
      const [from, to] = SEGMENTS[name]!;
      const [x0, y0] = place(from);
      const [x1, y1] = place(to);
      const length = Math.hypot(x1 - x0, y1 - y0);
      const ux = (x1 - x0) / length;
      const uy = (y1 - y0) / length;
      /** `along` the segment from its start, `side` across it. */
      const at = (along: number, side: number) => lean(x0 + ux * along - uy * side, y0 + uy * along + ux * side);
      const tip = Math.min(t / 2, length / 3);
      p.polygon([at(gap, 0), at(gap + tip, t / 2), at(length - gap - tip, t / 2), at(length - gap, 0), at(length - gap - tip, -t / 2), at(gap + tip, -t / 2)], color);
    }
    left += w + cap * SPACING;
  }
}
