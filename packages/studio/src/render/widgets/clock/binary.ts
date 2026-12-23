import type { Painter } from "../../painter.ts";
import { clamp, content, lineRow, sizeFor, stack, type Row } from "../../kit.ts";
import { clockText, dateTexts, pad2, type ZonedTime } from "../../time.ts";
import type { Box } from "../../types.ts";

const BITS = [2, 4, 3, 4]; // hour tens and ones, minute tens and ones
const PAIR_GAP = 0.45; // extra space between hours and minutes, in columns

/** Binary-coded decimal: four columns of dots, read bottom-up (1, 2, 4, 8). */
function dots(p: Painter, box: Box, digits: number[], showDigits: boolean): void {
  const digitShare = showDigits ? 0.85 : 0;
  const pitch = Math.min(box.h / (4 + digitShare), box.w / (4 + PAIR_GAP));
  const stepX = Math.min(box.w / (4 + PAIR_GAP), pitch * 1.45);
  const x0 = box.x + (box.w - stepX * (4 + PAIR_GAP)) / 2;
  const y0 = box.y + (box.h - pitch * (4 + digitShare)) / 2;
  const r = pitch * 0.4;
  const rim = Math.max(p.mono ? 1 : 1.5, r * 0.12);
  digits.forEach((digit, col) => {
    const cx = x0 + stepX * (col + 0.5 + (col > 1 ? PAIR_GAP : 0));
    const color = col > 1 ? p.palette.accent : p.palette.ink;
    for (let bit = 0; bit < BITS[col]!; bit++) {
      const cy = y0 + (3 - bit) * pitch + pitch / 2;
      if ((digit >> bit) & 1) p.circle(cx, cy, r, { fill: color });
      else p.circle(cx, cy, r - rim / 2, { stroke: p.palette.line, width: rim });
    }
    if (showDigits) p.text(String(digit), cx, y0 + pitch * 4.25, { size: sizeFor(pitch * 0.52), weight: 700, color, align: "center" });
  });
  // Row weights, when a column's worth of room is left beside the grid.
  if (x0 - box.x >= pitch * 0.7) {
    const size = sizeFor(clamp(pitch * 0.3, 7, 22));
    for (let bit = 0; bit < 4; bit++) {
      p.text(String(1 << bit), x0 - pitch * 0.25, y0 + (3 - bit) * pitch + pitch / 2 - p.capHeight(size) / 2, { size, weight: 600, color: p.palette.dim, align: "right" });
    }
  }
}

export function drawBinary(p: Painter, box: Box, time: ZonedTime, hour24: boolean, showDate: boolean): void {
  const inner = content(box);
  const t = clockText(time, hour24);
  const digits = [...pad2(Number(t.hours)), ...t.minutes].map(Number);
  const cap = inner.h >= 110 ? Math.round(clamp(Math.min(inner.h * 0.075, inner.w * 0.08), 8, 32)) : 0;
  const texts = showDate ? dateTexts(time).map((d) => (t.suffix ? `${t.suffix} · ${d}` : d)) : [];
  if (t.suffix) texts.push(t.suffix);
  const captioned = cap > 0 && texts.length > 0;
  const gap = captioned ? Math.round(cap * 0.9) : 0;
  const height = inner.h - (captioned ? cap + gap : 0);
  const rows: Row[] = [{ h: height, draw: (y) => dots(p, { ...inner, y, h: height }, digits, inner.h >= 56) }];
  if (captioned) rows.push(lineRow(p, inner, texts, cap, { weight: 600, color: p.palette.dim }));
  stack(inner, rows, gap);
}
