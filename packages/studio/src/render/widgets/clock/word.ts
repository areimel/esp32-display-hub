import type { Painter, TextStyle } from "../../painter.ts";
import { clamp, content, lineRow, sizeFor, stack, type Row } from "../../kit.ts";
import { dateTexts, type ZonedTime } from "../../time.ts";
import type { Box } from "../../types.ts";
import { COLS, GRID, litWords, ROWS, wordAt, type Word } from "./wordclock.ts";

const MIN_PITCH = 11; // below this the grid is unreadable and the phrase alone is shown

function grid(p: Painter, box: Box, lit: Word[]): void {
  const pitchY = Math.min(box.h / ROWS, (box.w / COLS) * 1.15);
  const pitchX = Math.min(box.w / COLS, pitchY * 1.5);
  const cap = Math.min(pitchY * 0.66, pitchX * 0.68);
  const size = sizeFor(cap);
  const x0 = box.x + (box.w - pitchX * COLS) / 2;
  const y0 = box.y + (box.h - pitchY * ROWS) / 2;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cx = x0 + pitchX * (c + 0.5);
      const top = y0 + pitchY * r + (pitchY - p.capHeight(size)) / 2;
      const on = wordAt(lit, r, c);
      const style: TextStyle = { size, weight: on ? 700 : 500, align: "center", color: on ? (on.hour ? p.palette.accent : p.palette.ink) : p.palette.line };
      // One-bit panels cannot dim a letter, so the unlit ones become dots that keep the grid.
      if (!on && p.mono) p.circle(cx, top + cap / 2, Math.max(1, cap * 0.09), { fill: p.palette.ink });
      else p.text(GRID[r]![c]!, cx, top, style);
    }
  }
}

/** Small boxes: the sentence itself in big type, the hour in the accent colour. */
function sentence(p: Painter, box: Box, lit: Word[]): void {
  const before = lit.filter((w) => !w.hour && w.text !== "OCLOCK").map((w) => w.text);
  const hour = lit.find((w) => w.hour)!.text;
  const lines: [string, boolean][] = [["IT IS", false]];
  const middle = before.slice(2);
  if (middle.length > 1) lines.push([middle.slice(0, -1).join(" "), false], [middle.at(-1)!, false]);
  else if (middle.length) lines.push([middle[0]!, false]);
  lines.push([hour, true]);
  if (lit.some((w) => w.text === "OCLOCK")) lines.push(["O’CLOCK", false]);
  const gapShare = 0.35;
  const maxCap = box.h / (lines.length + gapShare * (lines.length - 1));
  const size = Math.min(...lines.map(([text]) => p.fit(text, box.w, maxCap, { weight: 700 })));
  const rows: Row[] = lines.map(([text, accent]) => ({
    h: p.capHeight(size),
    draw: (y) => p.text(text, box.x + box.w / 2, y, { size, weight: 700, align: "center", color: accent ? p.palette.accent : p.palette.ink }),
  }));
  stack(box, rows, p.capHeight(size) * gapShare);
}

export function drawWord(p: Painter, box: Box, time: ZonedTime, showDate: boolean): void {
  const inner = content(box);
  const lit = litWords(time.hour, time.minute);
  const cap = showDate && inner.h >= 220 ? Math.round(clamp(inner.h * 0.05, 9, 26)) : 0;
  const gap = cap ? cap : 0;
  const height = inner.h - cap - gap;
  if (Math.min(height / ROWS, inner.w / COLS) < MIN_PITCH) return sentence(p, inner, lit);
  const rows: Row[] = [{ h: height, draw: (y) => grid(p, { ...inner, y, h: height }, lit) }];
  if (cap) rows.push(lineRow(p, inner, dateTexts(time), cap, { weight: 600, color: p.palette.dim }));
  stack(inner, rows, gap);
}
