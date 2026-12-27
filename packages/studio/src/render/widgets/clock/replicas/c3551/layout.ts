// Pure geometry: a box in, named rectangles out. Square boxes follow the watch's own proportions.
import { clamp } from "../../../../kit.ts";
import type { Box } from "../../../../types.ts";
import type { Dial } from "../../dial.ts";

export interface Layout {
  time: Box;
  hands?: Box;
  dial?: Dial;
  small?: Box;
  name?: { cx: number; cy: number; cap: number };
  /** The DST ALM SIG MUTE row: centre line and the four centres. */
  labels?: { cy: number; cap: number; xs: number[] };
  badge?: { cx: number; cy: number; h: number };
  /** The button names beside the LCD. */
  side?: { cap: number; left: number; right: number };
}

/** A box from its edges, on whole pixels so window edges stay crisp. */
function edges(x0: number, y0: number, x1: number, y1: number): Box {
  const x = Math.round(x0);
  const y = Math.round(y0);
  return { x, y, w: Math.max(1, Math.round(x1) - x), h: Math.max(1, Math.round(y1) - y) };
}

const LABELS_AT = [0.106, 0.364, 0.62, 0.879]; // across the LCD
const labelRow = (x: number, w: number, cy: number, cap: number) => ({ cy, cap, xs: LABELS_AT.map((f) => x + w * f) });

/** Too small for more than the time. */
function timeOnly(box: Box): Layout {
  const m = Math.max(1, Math.round(Math.min(box.w, box.h) * 0.04));
  const w = Math.min(box.w - m * 2, box.h * 4);
  const h = Math.min(box.h - m * 2, box.w * 0.6);
  const x = box.x + (box.w - w) / 2;
  const y = box.y + (box.h - h) / 2;
  return { time: edges(x, y, x + w, y + h) };
}

function square(box: Box, showDial: boolean): Layout {
  const s = Math.min(box.w, box.h);
  const X = (f: number) => box.x + box.w * f;
  const Y = (f: number) => box.y + box.h * f;
  // Smaller boxes give the LCD more of the glass as the print around it is dropped.
  const [left, right, top, bottom] = s >= 300 ? [0.125, 0.87, 0.155, 0.86]
    : s >= 200 ? [0.105, 0.895, 0.135, 0.852]
    : s >= 150 ? [0.045, 0.955, 0.135, 0.852]
    : s >= 120 ? [0.04, 0.96, 0.14, 0.96]
    : [0.03, 0.97, 0.03, 0.97];
  const x = X(left!);
  const y = Y(top!);
  const w = X(right!) - x;
  const h = Y(bottom!) - y;
  const u = (f: number) => x + w * f;
  const v = (f: number) => y + h * f;
  const layout: Layout = {
    hands: edges(u(0), v(0), u(0.604), v(0.688)),
    small: edges(u(0.617), v(showDial ? 0.404 : 0), u(1), v(0.688)),
    time: edges(u(0), v(0.708), u(1), v(1)),
  };
  if (showDial) layout.dial = { cx: u(0.8), cy: v(0.197), r: Math.min(w * 0.148, h * 0.158) };
  if (s >= 120) layout.name = { cx: X(0.5), cy: Y(s >= 300 ? 0.085 : 0.072), cap: Math.max(7, s * (s >= 300 ? 0.034 : 0.043)) };
  if (s >= 150) {
    layout.labels = labelRow(x, w, Y(s >= 300 ? 0.887 : 0.881), Math.max(5, s * 0.026));
    layout.badge = { cx: X(0.5), cy: Y(s >= 300 ? 0.942 : 0.951), h: Math.max(11, s * 0.06) };
  }
  if (s >= 200) layout.side = { cap: Math.max(5, s * 0.026), left: X(left! * 0.45), right: X(1 - (1 - right!) * 0.45) };
  return layout;
}

/** Hands on the left at full height; a column of name, dial and date, time, then the printed row. */
function wide(box: Box, showDial: boolean): Layout {
  const m = Math.max(2, Math.round(box.h * 0.035));
  const inner = box.h - m * 2;
  const handsW = Math.min(inner * 0.95, box.w * 0.42);
  const colW = Math.min(box.w - handsW - m * 3, inner * 1.8);
  const x0 = box.x + (box.w - handsW - colW - m) / 2;
  const x = x0 + handsW + m;
  const full = box.h >= 150;
  const nameCap = full ? Math.max(7, box.h * 0.048) : 0;
  const labelCap = Math.max(5, box.h * 0.026);
  const badgeH = Math.max(11, box.h * 0.07);
  const head = full ? nameCap + m * 2 : 0;
  const foot = full ? labelCap + badgeH + m * 2 : 0;
  const free = inner - head - foot;
  const timeH = Math.min(free * 0.5, colW * 0.38);
  const top = box.y + m + head;
  const rowH = Math.max(1, free - timeH - m);
  const bottom = box.y + m + head + free;
  const half = (colW - m) / 2;
  const smallH = Math.min(rowH, (showDial ? half : colW) * 1.05);
  const smallY = top + (rowH - smallH) / 2;
  const layout: Layout = {
    hands: edges(x0, box.y + m, x0 + handsW, box.y + box.h - m),
    small: edges(showDial ? x + half + m : x, smallY, x + colW, smallY + smallH),
    time: edges(x, bottom - timeH, x + colW, bottom),
  };
  if (showDial) layout.dial = { cx: x + half / 2, cy: top + rowH / 2, r: Math.min(half, rowH) / 2.45 };
  if (full) {
    layout.name = { cx: x + colW / 2, cy: box.y + m + nameCap / 2 + m / 2, cap: nameCap };
    layout.labels = labelRow(x, colW, bottom + m / 2 + labelCap / 2 + 1, labelCap);
    layout.badge = { cx: x + colW / 2, cy: box.y + box.h - m - badgeH / 2, h: badgeH };
  }
  return layout;
}

function tall(box: Box, showDial: boolean): Layout {
  const m = Math.max(2, Math.round(box.w * 0.035));
  const w = box.w - m * 2;
  const x = box.x + m;
  const nameCap = box.w >= 120 ? Math.max(7, box.w * 0.055) : 0;
  const labelCap = Math.max(5, box.w * 0.032);
  const badgeH = Math.max(11, box.w * 0.08);
  const head = nameCap ? nameCap + m * 2 : 0;
  const foot = box.w >= 150 ? labelCap + badgeH + m * 2 : 0;
  const rowH = w * 0.46;
  const timeH = w * 0.36;
  const handsH = Math.min(w, box.h - m * 4 - head - foot - rowH - timeH);
  if (handsH < 40) return timeOnly(box);
  let y = box.y + (box.h - head - handsH - rowH - timeH - foot - m * 2) / 2;
  const layout: Layout = { time: edges(0, 0, 1, 1) };
  if (nameCap) layout.name = { cx: box.x + box.w / 2, cy: y + m / 2 + nameCap / 2, cap: nameCap };
  y += head;
  layout.hands = edges(x, y, x + w, y + handsH);
  y += handsH + m;
  const half = (w - m) / 2;
  layout.small = edges(showDial ? x + half + m : x, y, x + w, y + rowH);
  if (showDial) layout.dial = { cx: x + half / 2, cy: y + rowH / 2, r: clamp(Math.min(half, rowH) / 2.45, 1, box.w) };
  y += rowH + m;
  layout.time = edges(x, y, x + w, y + timeH);
  y += timeH;
  if (foot) {
    layout.labels = labelRow(x, w, y + m / 2 + labelCap / 2 + 1, labelCap);
    layout.badge = { cx: box.x + box.w / 2, cy: y + m * 1.5 + labelCap + badgeH / 2, h: badgeH };
  }
  return layout;
}

export function layoutFor(box: Box, showDial: boolean): Layout {
  if (Math.min(box.w, box.h) < 70) return timeOnly(box);
  const ratio = box.w / box.h;
  // Slightly wide panels keep the watch's own arrangement: it gives a larger time than two columns.
  if (ratio > 1.4) return wide(box, showDial);
  return ratio < 0.8 ? tall(box, showDial) : square(box, showDial);
}
