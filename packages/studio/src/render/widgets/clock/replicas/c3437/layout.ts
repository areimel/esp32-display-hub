// Pure geometry: a box in, named rectangles out, all on whole pixels. Square boxes follow the watch.
import type { Box } from "../../../../types.ts";
import { edges } from "../shared/glass.ts";

/** A line of printing: its ends, centre line and cap height. */
export interface Strip { x0: number; x1: number; cy: number; cap: number }

export interface Layout {
  /** The LCD window and the width of the grey bevel around it. */
  lcd: Box;
  bevel: number;
  time: Box;
  day?: Box;
  map?: Box;
  /** The MUTE, ALM and SIG cells. */
  status: Box[];
  /** The solid dividers ruled across the LCD. */
  rules: Box[];
  /** The thin line near the edge of the glass, as a distance from the edge. */
  line?: number;
  name?: Strip;
  title?: Strip;
  brand?: Strip;
  /** The button names: their cap, two columns and two heights. */
  side?: { cap: number; left: number; right: number; upper: number; lower: number };
}

const RATIO = 2; // room for the map, width over height

const strip = (x0: number, x1: number, cy: number, cap: number): Strip => ({ x0: Math.round(x0), x1: Math.round(x1), cy: Math.round(cy), cap });
const ruleFor = (w: number) => Math.max(1, Math.round(w * 0.011));
const bevelFor = (s: number) => (s >= 60 ? Math.max(2, Math.round(s * 0.021)) : 0);

/** Three status cells in a row or a column, with the rules between them. */
function cells(area: Box, t: number, across: boolean): { status: Box[]; rules: Box[] } {
  const size = ((across ? area.w : area.h) - t * 2) / 3;
  const cut = (from: number, to: number) => across
    ? edges(area.x + from, area.y, area.x + to, area.y + area.h)
    : edges(area.x, area.y + from, area.x + area.w, area.y + to);
  return {
    status: [0, 1, 2].map((i) => cut(i * (size + t), i * (size + t) + size)),
    rules: [1, 2].map((i) => cut(i * (size + t) - t, i * (size + t))),
  };
}

/** Too small for more than the time. */
function timeOnly(box: Box): Layout {
  const m = Math.max(1, Math.round(Math.min(box.w, box.h) * 0.04));
  const w = Math.min(box.w - m * 2, box.h * 4);
  const h = Math.min(box.h - m * 2, box.w * 0.75);
  const x = box.x + (box.w - w) / 2;
  const y = box.y + (box.h - h) / 2;
  const lcd = edges(x, y, x + w, y + h);
  return { lcd, bevel: 0, time: lcd, status: [], rules: [] };
}

/** The watch's arrangement: status and map over the day row and the time. */
function square(box: Box): Layout {
  const s = Math.min(box.w, box.h);
  const X = (f: number) => box.x + box.w * f;
  const Y = (f: number) => box.y + box.h * f;
  const bevel = bevelFor(s);
  const [left, top, bottom] = s >= 200 ? [0.095, 0.14, 0.864] : s >= 140 ? [0.035, 0.14, 0.855]
    : s >= 120 ? [0.03, 0.14, 0.97] : [0.025, 0.025, 0.975];
  const lcd = edges(X(left!) + bevel, Y(top!) + bevel, X(1 - left!) - bevel, Y(bottom!) - bevel);
  const u = (f: number) => lcd.x + lcd.w * f;
  const v = (f: number) => lcd.y + lcd.h * f;
  const layout: Layout = { lcd, bevel, time: lcd, status: [], rules: [] };
  if (s >= 70) {
    const t = ruleFor(lcd.w);
    const under = Math.round(v(0.37));
    const pad = Math.max(1, Math.round(lcd.h * 0.035));
    let mapX = lcd.x + pad * 2;
    if (lcd.w >= 100 && s >= 100) {
      const column = edges(u(0.015), lcd.y, lcd.x + Math.min(lcd.w * 0.31, lcd.h * 0.37), under);
      const three = cells(column, t, false);
      layout.status = three.status;
      layout.rules.push(...three.rules, edges(column.x + column.w, lcd.y, column.x + column.w + t, under));
      mapX = column.x + column.w + t + pad;
    }
    layout.map = edges(mapX, lcd.y + pad, u(1) - pad, under - pad);
    layout.rules.push(edges(u(0.015), under, u(0.985), under + t));
    layout.day = edges(u(0.03), v(0.415), u(0.97), v(0.61));
    layout.time = edges(u(0), v(0.62), u(1), v(0.995));
  } else {
    layout.day = edges(u(0.03), v(0.06), u(0.97), v(0.34));
    layout.time = edges(u(0), v(0.38), u(1), v(1));
  }
  if (s >= 120) {
    const inner = strip(lcd.x - bevel, lcd.x + lcd.w + bevel, Y(0.076), Math.max(7, s * 0.05));
    layout.name = inner;
    if (s >= 140) layout.title = { ...inner, cap: Math.max(5, s * 0.042) };
  }
  if (s >= 140) layout.brand = strip(X(0.1), X(0.9), Y(0.927), Math.max(6, s * 0.046));
  if (s >= 150) layout.line = Math.max(2, Math.round(s * 0.018));
  if (s >= 200) {
    layout.side = { cap: Math.max(6, s * 0.034), left: X(left! * 0.6), right: X(1 - left! * 0.6), upper: Y(0.29), lower: Y(0.715) };
  }
  return layout;
}

/** Map and status on the left, day and time on the right, in one ruled LCD. Very flat boxes use one line. */
function wide(box: Box): Layout {
  const s = box.h;
  const m = Math.max(1, Math.round(s * 0.03));
  const bevel = bevelFor(s);
  const printed = s >= 120;
  const head = printed ? Math.round(s * 0.14) : m;
  const foot = printed ? Math.round(s * 0.12) : m;
  const sides = s >= 200 ? Math.round(s * 0.085) : m;
  const oneLine = s < 100 && box.w >= s * 4;
  const availW = box.w - (sides + bevel) * 2;
  const availH = box.h - head - foot - bevel * 2;
  const w = Math.min(availW, availH * (oneLine ? 7 : 3.2));
  const h = oneLine ? availH : Math.min(availH, w * 0.58);
  const x = box.x + (box.w - w) / 2;
  const y = box.y + (box.h - head - foot - bevel * 2 - h) / 2 + head + bevel;
  const lcd = edges(x, y, x + w, y + h);
  const layout: Layout = { lcd, bevel, time: lcd, status: [], rules: [] };
  const u = (f: number) => lcd.x + lcd.w * f;
  const v = (f: number) => lcd.y + lcd.h * f;
  const t = ruleFor(lcd.w);
  const pad = Math.max(1, Math.round(lcd.h * 0.025));
  if (oneLine) {
    layout.map = edges(u(0) + pad, v(0) + pad, u(0.28) - pad, v(1) - pad);
    layout.day = edges(u(0.3), v(0.28), u(0.55), v(0.72));
    layout.time = edges(u(0.57), v(0), u(1), v(1));
    layout.rules.push(edges(u(0.28), v(0.08), u(0.28) + t, v(0.92)));
  } else {
    const split = s >= 70 ? Math.round(u(0.39)) : lcd.x;
    if (s >= 70) {
      const leftW = split - lcd.x;
      const row = lcd.h >= 80 ? Math.round(lcd.h * 0.23) : 0;
      const mapH = Math.min(lcd.h - row - t - pad * 2, (leftW - pad * 2) / RATIO);
      // Spare height is shared above and below, so the column stays one block under its rule.
      const under = row ? Math.round(lcd.y + lcd.h - row - t) : lcd.y + lcd.h;
      layout.map = edges(lcd.x + pad, lcd.y + (under - lcd.y - mapH) / 2, split - pad, lcd.y + (under - lcd.y + mapH) / 2);
      if (row) {
        const three = cells(edges(lcd.x, under + t, split, lcd.y + lcd.h), t, true);
        layout.status = three.status;
        layout.rules.push(...three.rules, edges(lcd.x, under, split, under + t));
      }
      layout.rules.push(edges(split, lcd.y, split + t, lcd.y + lcd.h));
    }
    const from = s >= 70 ? split + t : lcd.x;
    layout.day = edges(from + lcd.w * 0.015, v(0.09), u(0.975), v(0.39));
    layout.time = edges(from, v(0.43), u(1), v(0.97));
  }
  if (printed) {
    // Printing sits a little inside the bevel's ends, clear of the line round the glass.
    const inset = Math.round(s * 0.035);
    const [x0, x1] = [lcd.x - bevel + inset, lcd.x + lcd.w + bevel - inset];
    const top = lcd.y - bevel - head / 2;
    layout.name = strip(x0, x1, top, Math.max(7, s * 0.065));
    layout.title = { ...layout.name, cap: Math.max(6, s * 0.052) };
    layout.brand = strip(x0, x1, lcd.y + lcd.h + bevel + foot / 2, Math.max(6, s * 0.052));
  }
  if (s >= 150) layout.line = Math.max(2, Math.round(s * 0.018));
  const margin = lcd.x - bevel - box.x;
  if (s >= 200 && margin >= s * 0.075) {
    // Midway between the line round the glass and the bevel.
    const inset = (margin + (layout.line ?? 0)) / 2;
    layout.side = { cap: Math.max(6, s * 0.034), left: box.x + inset, right: box.x + box.w - inset, upper: v(0.22), lower: v(0.78) };
  }
  return layout;
}

/** Name, title, map, status, day, time and the bottom line, one under another. */
function tall(box: Box): Layout {
  const s = box.w;
  const m = Math.max(1, Math.round(s * 0.035));
  const bevel = bevelFor(s);
  const w = s - (m + bevel) * 2;
  const t = ruleFor(w);
  const printed = s >= 90;
  const nameH = printed ? s * 0.13 : 0;
  const titleH = printed ? s * 0.11 : 0;
  const foot = printed ? s * 0.13 : 0;
  const statusH = w >= 90 ? Math.round(w * 0.16) : 0;
  const dayH = w * 0.2;
  const timeH = w * 0.36;
  const room = box.h - nameH - titleH - foot - bevel * 2 - m * 2;
  const mapH = Math.min(w / RATIO, room - statusH - dayH - timeH - t * 2 - m * 2);
  if (mapH < 16) return square(box);
  const h = mapH + statusH + dayH + timeH + t * (statusH ? 2 : 1) + m * 2;
  const x = box.x + m + bevel;
  let y = Math.round(box.y + (box.h - h - nameH - titleH - foot - bevel * 2) / 2);
  const top = y;
  y += Math.round(nameH + titleH) + bevel;
  const lcd = edges(x, y, x + w, y + h);
  const layout: Layout = { lcd, bevel, time: lcd, status: [], rules: [] };
  const inset = Math.max(1, Math.round(w * 0.02));
  layout.map = edges(x + inset, y + m, x + w - inset, y + m + mapH);
  let low = layout.map.y + layout.map.h + Math.round(m / 2);
  const rule = () => {
    layout.rules.push(edges(x, low, x + w, low + t));
    low += t;
  };
  rule();
  if (statusH) {
    const three = cells(edges(x, low, x + w, low + statusH), t, true);
    layout.status = three.status;
    layout.rules.push(...three.rules);
    low += statusH;
    rule();
  }
  layout.day = edges(x + inset * 2, low + m, x + w - inset * 2, low + m + dayH);
  layout.time = edges(x, lcd.y + lcd.h - timeH - 1, x + w, lcd.y + lcd.h - 1);
  if (printed) {
    layout.name = strip(box.x + m, box.x + s - m, top + nameH * 0.55, Math.max(7, s * 0.085));
    layout.title = strip(box.x + m, box.x + s - m, top + nameH + titleH * 0.4, Math.max(5, s * 0.058));
    layout.brand = strip(box.x + m, box.x + s - m, lcd.y + h + bevel + foot / 2, Math.max(6, s * 0.065));
    if (s >= 150) layout.line = Math.max(2, Math.round(s * 0.018));
  }
  return layout;
}

export function layoutFor(box: Box): Layout {
  if (Math.min(box.w, box.h) < 56) return timeOnly(box);
  const ratio = box.w / box.h;
  if (ratio > 1.4) return wide(box);
  return ratio < 0.8 ? tall(box) : square(box);
}
