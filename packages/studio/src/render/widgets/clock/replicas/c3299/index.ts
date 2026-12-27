// A replica of a real LCD world time watch: its black glass fills the box. The names on it are our own.
import type { Painter } from "../../../../painter.ts";
import type { ZonedTime } from "../../../../time.ts";
import type { Box } from "../../../../types.ts";
import type { DrawFace } from "../../types.ts";
import type { WorldTime } from "../../worldTime.ts";
import { dayAndDate } from "../shared/dayRow.ts";
import { edges, pane, print, printWidth } from "../shared/glass.ts";
import { lcdText, lcdWidth } from "../shared/segments.ts";
import { timeRow } from "../shared/timeRow.ts";
import { worldMap } from "../shared/worldmap/map.ts";
import { colorsFor, type Colors } from "./colors.ts";
import { dial } from "./dial.ts";
import { layoutFor, type Layout, type Mark } from "./layout.ts";

function printing(p: Painter, l: Layout, c: Colors): void {
  const mark = (at: Mark | undefined, text: string, stretch: number) => {
    if (at) print(p, text, at.cx, at.cy, at.cap, c.print, 0, stretch);
  };
  mark(l.title, "WORLD TIME", 1.15);
  mark(l.brand, "C-3299", 1.3);
  mark(l.badge, "ESP32", 1.2);
  mark(l.foot, "DISPLAY HUB", 1.15);
  for (const m of l.side?.marks ?? []) print(p, m.text, m.x, m.y, l.side!.cap, c.print, m.turn, 1.05);
}

/** The time window: a low part, and a raised part at the right joined to it by a slope. */
function timeGlass(p: Painter, low: Box, up: Box | undefined, c: Colors): void {
  if (!up) return pane(p, low, c.lcd);
  const cut = Math.round(Math.min(low.w, low.h) * 0.1);
  const slope = Math.round(up.h * 0.85);
  const [x0, x1, y0, y1] = [low.x, low.x + low.w, low.y, low.y + low.h];
  p.polygon([
    [x0 + cut, y0], [up.x - slope, y0], [up.x, up.y], [x1 - cut, up.y], [x1, up.y + cut],
    [x1, y1 - cut], [x1 - cut, y1], [x0 + cut, y1], [x0, y1 - cut], [x0, y0 + cut],
  ], c.lcd);
}

/** Weekday or city code, a hairline, month-day; a hairline under both. */
function dateRow(p: Painter, up: Box, world: WorldTime, showDate: boolean, c: Colors): void {
  const { day, date } = dayAndDate(world, showDate);
  const line = Math.max(1, Math.round(up.h * 0.04));
  const split = Math.round(up.x + up.w * 0.44);
  p.rect({ x: up.x - Math.round(up.h * 0.2), y: up.y + up.h - line, w: up.w + Math.round(up.h * 0.2), h: line }, c.ink);
  p.rect({ x: split, y: up.y + Math.round(up.h * 0.12), w: line, h: up.h - Math.round(up.h * 0.12) - line }, c.ink);
  // The widest day and date set the size, so it does not change from day to day.
  const cap = Math.min(up.h * 0.74, ((split - up.x) * 0.92) / lcdWidth("WED", 1), ((up.x + up.w - split) * 0.9) / lcdWidth("88-88", 1));
  const y = Math.round(up.y + (up.h - line - cap) / 2 + up.h * 0.03);
  lcdText(p, day, up.x + (split - up.x - lcdWidth(day, cap)) / 2, y, cap, c.ink);
  if (date) lcdText(p, date, split + (up.x + up.w - split - lcdWidth(date, cap)) / 2, y, cap, c.ink);
}

/** MUTE over ALM and SIG. We have none of them, so the segments stay off. */
function statusWindow(p: Painter, win: Box, c: Colors): void {
  pane(p, win, c.lcd);
  p.rect({ x: win.x, y: Math.round(win.y + win.h / 2), w: win.w, h: 1 }, c.ink);
  const cap = Math.min(win.h * 0.36, (win.w * 0.88) / lcdWidth("ALM  SIG", 1));
  if (cap < 4) return;
  for (const [i, text] of ["MUTE", "ALM  SIG"].entries()) {
    lcdText(p, text, win.x + (win.w - lcdWidth(text, cap)) / 2, win.y + win.h * (0.25 + i * 0.5) - cap / 2, cap, c.unlit);
  }
}

function mapWindow(p: Painter, win: Box, offset: number, c: Colors): void {
  pane(p, win, c.lcd);
  const m = Math.max(1, Math.round(win.h * 0.04));
  worldMap(p, edges(win.x, win.y + m, win.x + win.w, win.y + win.h - m), offset, { land: c.land, zone: c.ink, grid: c.grid });
}

/** The time row, with a solid PM sign for the afternoon. */
function timeWindow(p: Painter, win: Box, t: ZonedTime, hour24: boolean, c: Colors): void {
  const { cap, x, y } = timeRow(p, win, t, { hour24, seconds: !p.mono, mark: 0.36, color: c.ink });
  if (hour24 || t.hour < 12) return;
  const size = Math.max(5, cap * 0.17);
  // The room up to the hours; a "1" leaves most of its own cell free. Small rows keep only the P.
  const free = x - win.x - 1 + cap * (t.hour % 12 >= 10 || t.hour % 12 === 0 ? 0.66 : 0.36);
  const wide = (text: string) => printWidth(p, text, size, 1.15);
  const sign = wide("PM") <= free ? "PM" : "P";
  const left = Math.max(win.x + 1, Math.min(x, win.x + 1 + free - wide(sign)));
  print(p, sign, left + wide(sign) / 2, y + cap * 0.24 + size / 2, size, c.ink, 0, 1.15);
}

export const drawC3299: DrawFace = (p, box, time, hour24, showDate, world) => {
  const c = colorsFor(p.mono);
  const l = layoutFor(box, !p.mono); // e-ink cannot show unlit segments
  p.rect(box, c.glass);
  if (l.dial) dial(p, l.dial, time, c); // home time
  if (l.status) statusWindow(p, l.status, c);
  if (l.map) mapWindow(p, l.map, world.offset, c);
  timeGlass(p, l.time, l.date, c);
  if (l.date) dateRow(p, l.date, world, showDate, c);
  timeWindow(p, l.time, world.time, hour24, c);
  printing(p, l, c);
};
