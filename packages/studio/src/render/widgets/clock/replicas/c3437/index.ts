// A replica of a real LCD watch: its black glass fills the box. The names on it are our own.
import type { Painter } from "../../../../painter.ts";
import type { Box } from "../../../../types.ts";
import type { DrawFace } from "../../types.ts";
import { dayAndDate } from "../shared/dayRow.ts";
import { print, printWidth } from "../shared/glass.ts";
import { lcdText, lcdWidth } from "../shared/segments.ts";
import { timeRow } from "../shared/timeRow.ts";
import { worldMap } from "../shared/worldmap/map.ts";
import { colorsFor, type Colors } from "./colors.ts";
import { layoutFor, type Layout, type Strip } from "./layout.ts";

const STRETCH = { name: 1.3, title: 1.08, brand: 1.12 };

function rounded(p: Painter, b: Box, r: number, color: string, stroke?: number): void {
  p.ctx.beginPath();
  p.ctx.roundRect(b.x, b.y, b.w, b.h, Math.max(0, r));
  if (stroke === undefined) {
    p.ctx.fillStyle = color;
    p.ctx.fill();
    return;
  }
  p.ctx.strokeStyle = color;
  p.ctx.lineWidth = stroke;
  p.ctx.stroke();
}

const grown = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + by * 2, h: b.h + by * 2 });

/** The model name and the title between two small triangles; side by side when they share a line. */
function heading(p: Painter, l: Layout, c: Colors): void {
  const { name, title } = l;
  if (!name) return;
  const shared = title && title.cy === name.cy;
  const span = name.x1 - name.x0;
  const mid = (name.x0 + name.x1) / 2;
  const titleWidth = (s: Strip, cap: number) => printWidth(p, "WORLD TIME", cap, STRETCH.title) + cap * 2;
  const nameW = printWidth(p, "C-3437", name.cap, STRETCH.name);
  const wanted = shared ? nameW + titleWidth(title, title.cap) + name.cap * 0.8 : nameW;
  const k = Math.min(1, span / wanted);
  const nameCap = name.cap * k;
  const fits = title && (shared ? title.cap * k >= 5 : true);
  print(p, "C-3437", fits && shared ? name.x0 + (nameW * k) / 2 : mid, name.cy, nameCap, c.print, 0, STRETCH.name);
  if (!fits) return;
  const cap = shared ? title.cap * k : Math.min(title.cap, (title.cap * (title.x1 - title.x0)) / titleWidth(title, title.cap));
  if (cap < 5) return;
  const full = titleWidth(title, cap);
  const cx = shared ? title.x1 - full / 2 : mid;
  print(p, "WORLD TIME", cx, title.cy, cap, c.label, 0, STRETCH.title);
  const h = cap * 0.4;
  for (const side of [-1, 1]) {
    const tip = cx + (side * full) / 2;
    const base = tip - side * cap * 0.6;
    p.polygon([[tip, title.cy], [base, title.cy - h], [base, title.cy + h]], c.label);
  }
}

function printing(p: Painter, box: Box, l: Layout, c: Colors): void {
  if (l.line) rounded(p, grown(box, -l.line), l.line * 4, c.line, Math.max(1, Math.round(l.line / 3)));
  heading(p, l, c);
  if (l.brand) {
    const { x0, x1, cy, cap } = l.brand;
    const k = Math.min(1, (x1 - x0) / printWidth(p, "DISPLAY HUB", cap, STRETCH.brand));
    print(p, "DISPLAY HUB", (x0 + x1) / 2, cy, cap * k, c.brand, 0, STRETCH.brand);
  }
  if (!l.side) return;
  const { cap, left, right, upper, lower } = l.side;
  print(p, "ADJUST", left, upper, cap, c.label, -1);
  print(p, "MODE", left, lower, cap, c.label, -1);
  print(p, "LIGHT", right, upper, cap, c.label, 1);
  print(p, "SEARCH", right, lower, cap, c.label, 1);
}

/** None of the three is ever on, so they show as unlit segments. */
function statusCells(p: Painter, l: Layout, color: string): void {
  const first = l.status[0];
  if (!first) return;
  const widest = printWidth(p, "MUTE", 10, 1.1) / 10;
  const cap = Math.min(first.h * 0.68, (first.w * 0.82) / widest);
  for (const [i, label] of ["MUTE", "ALM", "SIG"].entries()) {
    const b = l.status[i]!;
    print(p, label, b.x + b.w / 2, b.y + b.h / 2, cap, color, 0, 1.1);
  }
}

export const drawC3437: DrawFace = (p, box, _time, hour24, showDate, world) => {
  const c = colorsFor(p.mono);
  const l = layoutFor(box);
  const { time } = world;
  p.rect(box, c.glass);
  printing(p, box, l, c);
  if (l.bevel) rounded(p, grown(l.lcd, l.bevel), l.bevel * 3, c.bevel);
  rounded(p, l.lcd, l.bevel ? l.bevel * 2 : Math.min(l.lcd.w, l.lcd.h) * 0.08, c.lcd);
  for (const rule of l.rules) p.rect(rule, c.ink);
  if (c.faint) statusCells(p, l, c.faint);
  if (l.map) worldMap(p, l.map, world.offset, { land: c.land, zone: c.zone });

  const afternoon = !hour24 && time.hour >= 12;
  // With no day row, a small P beside the time stands for PM.
  const beside = !l.day && afternoon && Math.min(box.w, box.h) >= 48;
  const seconds = !p.mono; // e-ink redraws once a minute
  const row = timeRow(p, l.time, time, { hour24, seconds, mark: beside ? 0.4 : 0, color: c.ink });
  if (beside) print(p, "P", row.x + row.cap * 0.15, row.y + row.cap * 0.2, Math.max(5, row.cap * 0.4), c.ink);
  if (!l.day) return;

  const sign = Math.max(5, Math.min(l.day.h * 0.34, l.day.w * 0.07));
  const signW = printWidth(p, "PM", sign, 1.15);
  // Over a wider LCD than the time needs, the sign stays with the digits.
  const stacked = l.day.y + l.day.h <= l.time.y;
  const left = stacked ? Math.max(l.day.x, row.x - signW) : l.day.x;
  if (afternoon) print(p, "PM", left + signW / 2, l.day.y + sign / 2, sign, c.ink, 0, 1.15);
  const { day, date } = dayAndDate(world, showDate);
  // The row ends where the seconds end; the time row is centred, so that edge mirrors its left one.
  const right = stacked ? Math.min(l.day.x + l.day.w, l.time.x * 2 + l.time.w - row.x) : l.day.x + l.day.w;
  const from = left + signW + sign * 0.5;
  // The widest words set the size and place, so neither moves from day to day.
  const wordW = lcdWidth("WWW", 1);
  const dateW = lcdWidth("88-88", 1);
  const cap = Math.min(l.day.h, (right - from) / (wordW + 0.24 + dateW));
  const y = Math.round(l.day.y + (l.day.h - cap) / 2);
  if (date) lcdText(p, date, right - lcdWidth(date, cap), y, cap, c.ink);
  if (day) lcdText(p, day, right - (dateW + 0.24 + wordW) * cap, y, cap, c.ink);
};
