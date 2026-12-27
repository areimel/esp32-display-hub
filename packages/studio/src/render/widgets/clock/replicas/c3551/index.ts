// A replica of a real LCD watch: its black glass fills the box. The names on it are our own.
import { TEXT_FONT, type Painter } from "../../../../painter.ts";
import { sizeFor } from "../../../../kit.ts";
import { pad2, WEEKDAYS, type ZonedTime } from "../../../../time.ts";
import type { Box } from "../../../../types.ts";
import type { DrawFace } from "../../types.ts";
import { pane, print } from "../shared/glass.ts";
import { lcdText, lcdWidth } from "../shared/segments.ts";
import { timeRow } from "../shared/timeRow.ts";
import { colorsFor, type Colors } from "./colors.ts";
import { handsWindow, secondsDial } from "./dials.ts";
import { layoutFor, type Layout } from "./layout.ts";

function printing(p: Painter, box: Box, l: Layout, c: Colors): void {
  if (l.name) print(p, "C-3551", l.name.cx, l.name.cy, l.name.cap, c.print, 0, 1.3);
  for (const [i, label] of ["DST", "ALM", "SIG", "MUTE"].entries()) {
    if (l.labels) print(p, label, l.labels.xs[i]!, l.labels.cy, l.labels.cap, c.print);
  }
  if (l.badge) {
    const { cx, cy, h } = l.badge;
    const cap = Math.max(5, h * 0.56);
    const half = p.measure("ESP32", { size: sizeFor(cap), weight: 700, font: TEXT_FONT }) * 0.55 + h * 0.4;
    const [top, low, cut] = [cy - h / 2, cy + h / 2, h * 0.38];
    p.polygon([[cx - half, top], [cx + half, top], [cx + half, low - cut], [cx + half - cut, low], [cx - half + cut, low], [cx - half, low - cut]], c.print, Math.max(1, h * 0.09));
    print(p, "ESP32", cx, cy, cap, c.print, 0, 1.1);
  }
  if (!l.side) return;
  const { cap, left, right } = l.side;
  const at = (f: number) => box.y + box.h * f;
  const mark = Math.max(3, Math.round(cap * 0.8));
  const square = (x: number, y: number) => p.rect({ x: Math.round(x - mark / 2), y: Math.round(y - mark / 2), w: mark, h: mark }, c.print);
  for (const [x, turn, upper, lower] of [[left, -1, "ADJUST", "MODE"], [right, 1, "LIGHT", "SEARCH"]] as const) {
    square(x, at(0.208));
    print(p, upper, x, at(0.31), cap, c.print, turn);
    print(p, lower, x, at(0.69), cap, c.print, turn);
    square(x, at(0.792));
  }
}

/** Weekday over month and day. */
function dateWindow(p: Painter, win: Box, t: ZonedTime, c: Colors): void {
  const lines = [(WEEKDAYS[t.weekday] ?? "").slice(0, 3).toUpperCase(), `${t.month + 1}-${pad2(t.day)}`];
  // The widest date sets the size, so it does not change from month to month.
  const cap = Math.min(win.h * 0.35, (win.w * 0.86) / lcdWidth("88-88", 1));
  const gap = Math.min(cap * 0.45, win.h * 0.1);
  let y = win.y + (win.h - cap * 2 - gap) / 2;
  for (const line of lines) {
    lcdText(p, line, win.x + (win.w - lcdWidth(line, cap)) / 2, y, cap, c.segment);
    y += cap + gap;
  }
}

/** The time row, with a P for the afternoon. */
function timeWindow(p: Painter, win: Box, t: ZonedTime, hour24: boolean, seconds: boolean, c: Colors): void {
  const { cap, x } = timeRow(p, win, t, { hour24, seconds, mark: 0.3, color: c.segment });
  if (hour24 || t.hour < 12) return;
  const size = Math.min(Math.max(7, cap * 0.3), win.h * 0.26);
  // On the watch this is one solid sign, not segments.
  print(p, "P", x + size * 0.35, win.y + win.h * 0.13 + size / 2, size, c.segment, 0, 1.15);
}

export const drawC3551: DrawFace = (p, box, time, hour24, showDate) => {
  const c = colorsFor(p.mono);
  const seconds = !p.mono; // e-ink redraws once a minute
  const l = layoutFor(box, seconds);
  p.rect(box, c.glass);
  if (l.hands) {
    pane(p, l.hands, c.lcd);
    handsWindow(p, l.hands, time, c, seconds);
  }
  if (l.dial) secondsDial(p, l.dial, time.second, c);
  if (l.small) {
    pane(p, l.small, c.lcd);
    if (showDate) dateWindow(p, l.small, time, c);
  }
  pane(p, l.time, c.lcd, true);
  timeWindow(p, l.time, time, hour24, seconds, c);
  // Of the four indicators only summer time is ever on.
  if (l.labels && time.dst) {
    const w = Math.round(l.labels.cap * 3);
    const h = Math.max(2, Math.round(l.time.h * 0.06));
    p.rect({ x: Math.round(l.labels.xs[0]! - w / 2), y: l.time.y + l.time.h - h, w, h }, c.segment);
  }
  printing(p, box, l, c);
};
