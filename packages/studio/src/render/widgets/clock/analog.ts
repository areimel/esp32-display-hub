import type { Painter } from "../../painter.ts";
import { clamp, content, lineRow, sizeFor, stack, type Row } from "../../kit.ts";
import { clockText, dateTexts, MONTHS, WEEKDAYS, type ZonedTime } from "../../time.ts";
import type { Box } from "../../types.ts";

interface Dial { cx: number; cy: number; r: number }

/** Point `len` from the centre, `turn` of a full circle clockwise from 12. */
const polar = (d: Dial, turn: number, len: number): [number, number] => [
  d.cx + Math.sin(turn * Math.PI * 2) * len,
  d.cy - Math.cos(turn * Math.PI * 2) * len,
];

function ray(p: Painter, d: Dial, turn: number, from: number, to: number, width: number, color: string): void {
  p.line(...polar(d, turn, from), ...polar(d, turn, to), width, color);
}

function dial(p: Painter, d: Dial, t: ZonedTime): void {
  const { ink, dim, line, accent, bg } = p.palette;
  const unit = d.r / 50;
  p.circle(d.cx, d.cy, d.r - unit, { stroke: line, width: Math.max(1, unit) });
  const numerals = d.r >= 56;
  for (let i = 0; i < 60; i++) {
    const hourMark = i % 5 === 0;
    if (!hourMark && d.r < 90) continue;
    const quarter = i % 15 === 0;
    if (numerals && quarter) continue;
    const length = hourMark ? d.r * (quarter ? 0.2 : 0.11) : d.r * 0.04;
    const width = hourMark ? Math.max(1, unit * (quarter ? 2.8 : 1.6)) : Math.max(1, unit * 0.6);
    ray(p, d, i / 60, d.r * 0.9 - length, d.r * 0.9, width, hourMark ? ink : dim);
  }
  if (numerals) {
    const size = sizeFor(d.r * 0.17);
    for (const [n, turn] of [["12", 0], ["3", 0.25], ["6", 0.5], ["9", 0.75]] as const) {
      const [x, y] = polar(d, turn, d.r * 0.75);
      p.text(n, x, y - p.capHeight(size) / 2, { size, weight: 700, align: "center" });
    }
  }
  const hour = ((t.hour % 12) + t.minute / 60) / 12;
  const thick = Math.max(3, unit * 4.6);
  const thin = Math.max(2, unit * 2.8);
  ray(p, d, hour, -d.r * 0.08, d.r * 0.48, thick, ink);
  // A background halo keeps the hands apart where they cross, also on mono panels.
  ray(p, d, t.minute / 60, 0, d.r * 0.78, thin + Math.max(2, unit * 2), bg);
  ray(p, d, t.minute / 60, -d.r * 0.1, d.r * 0.78, thin, accent);
  p.circle(d.cx, d.cy, Math.max(3, unit * 4), { fill: accent });
  p.circle(d.cx, d.cy, Math.max(1, unit * 1.4), { fill: bg });
}

/** Digital time and date beside the dial on wide boxes. */
function side(p: Painter, box: Box, t: ZonedTime, hour24: boolean, showDate: boolean): void {
  const c = clockText(t, hour24);
  const time = `${c.hours}:${c.minutes}`;
  const size = p.fit(time, box.w, box.h * (showDate ? 0.32 : 0.45), { weight: 700 });
  const small = clamp(p.capHeight(size) * 0.34, 7, 34);
  const rows: Row[] = [lineRow(p, box, [time], p.capHeight(size), { weight: 700 })];
  if (c.suffix) rows.push(lineRow(p, box, [c.suffix], small, { weight: 700, color: p.palette.accent }));
  if (showDate) {
    const day = (WEEKDAYS[t.weekday] ?? "").toUpperCase();
    const month = (MONTHS[t.month] ?? "").toUpperCase();
    rows.push(lineRow(p, box, [day, day.slice(0, 3)], small, { weight: 600, color: p.palette.dim }));
    rows.push(lineRow(p, box, [`${month} ${t.day}`, `${month.slice(0, 3)} ${t.day}`], small, { weight: 600, color: p.palette.dim }));
  }
  stack(box, rows, small * 0.8);
}

export function drawAnalog(p: Painter, box: Box, time: ZonedTime, hour24: boolean, showDate: boolean): void {
  const inner = content(box);
  if (inner.w >= inner.h * 1.45 && inner.w - inner.h >= 56) {
    const diameter = inner.h;
    const spare = Math.max(0, inner.w - diameter * 2) / 2;
    const gap = Math.round(clamp(inner.w * 0.05, 6, 40));
    const x = inner.x + Math.min(spare, inner.w * 0.08);
    dial(p, { cx: x + diameter / 2, cy: inner.y + inner.h / 2, r: diameter / 2 }, time);
    const left = x + diameter + gap;
    side(p, { x: left, y: inner.y, w: inner.x + inner.w - left - (x - inner.x), h: inner.h }, time, hour24, showDate);
    return;
  }
  const cap = showDate && inner.h >= 100 ? Math.round(clamp(Math.min(inner.h * 0.075, inner.w * 0.08), 8, 34)) : 0;
  const gap = cap ? Math.round(cap * 0.8) : 0;
  const diameter = Math.min(inner.w, inner.h - cap - gap);
  const rows: Row[] = [{ h: diameter, draw: (y) => dial(p, { cx: inner.x + inner.w / 2, cy: y + diameter / 2, r: diameter / 2 }, time) }];
  if (cap) rows.push(lineRow(p, inner, dateTexts(time), cap, { weight: 600, color: p.palette.dim }));
  stack(inner, rows, gap);
}
