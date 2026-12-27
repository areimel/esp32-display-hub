// Pure geometry: a box in, named rectangles out. Square boxes follow the watch's own proportions.
import type { Box } from "../../../../types.ts";
import type { Dial } from "../../dial.ts";
import { edges, loneWindow } from "../shared/glass.ts";
import { MAP_RATIO } from "../shared/worldmap/map.ts";

export interface Mark { cx: number; cy: number; cap: number }

export interface Layout {
  /** The lower part of the time window. */
  time: Box;
  /** The raised part of the time window, for day and date. */
  date?: Box;
  /** The round dial; `r` is the outer radius of its ring. */
  dial?: Dial;
  status?: Box;
  map?: Box;
  title?: Mark;
  brand?: Mark;
  badge?: Mark;
  foot?: Mark;
  /** The button names beside the LCD. */
  side?: { cap: number; marks: { x: number; y: number; turn: number; text: string }[] };
}

/** The mounting plate reaches this far past the ring, as a share of its radius. */
export const PLATE = 1.03;
const UPPER = 0.43; // height of the day and date part, as a share of the time part

/** Too small for more than the time. */
const timeOnly = (box: Box): Layout => ({ time: loneWindow(box) });

/** Dial over time, for boxes too small for the map. */
function dialAndTime(box: Box): Layout {
  const s = Math.min(box.w, box.h);
  const x = box.x + (box.w - s) / 2;
  const y = box.y + (box.h - s) / 2;
  return { dial: { cx: box.x + box.w / 2, cy: y + s * 0.3, r: s * 0.27 }, time: edges(x + s * 0.03, y + s * 0.6, x + s * 0.97, y + s * 0.97) };
}

function square(box: Box, status: boolean): Layout {
  const s = Math.min(box.w, box.h);
  if (s < 90) return dialAndTime(box);
  // The part of the watch's glass that fills the box: smaller boxes crop the print away.
  const [sx0, sy0, sx1, sy1] = s >= 200 ? [0, 0, 1, 1]
    : s >= 150 ? [0.022, 0, 0.958, 1]
    : s >= 120 ? [0.025, 0.005, 0.955, 0.9]
    : [0.025, 0.075, 0.955, 0.9];
  const [w, h] = [box.w / (sx1! - sx0!), box.h / (sy1! - sy0!)];
  const X = (f: number) => box.x + (f - sx0!) * w;
  const Y = (f: number) => box.y + (f - sy0!) * h;
  const unit = Math.min(w, h);
  const full = s >= 150;
  const layout: Layout = {
    time: edges(X(full ? 0.085 : 0.05), Y(0.627), X(0.94), Y(0.884)),
    date: edges(X(0.515), Y(0.516), X(0.94), Y(0.627)),
    dial: { cx: X(0.287), cy: Y(0.32), r: unit * 0.222 },
    map: edges(X(0.538), Y(full && status ? 0.247 : 0.108), X(0.94), Y(0.485)),
  };
  if (full && status) layout.status = edges(X(0.538), Y(0.108), X(0.94), Y(0.224));
  if (full) {
    layout.badge = { cx: X(0.275), cy: Y(0.586), cap: Math.max(5, s * 0.032) };
    layout.foot = { cx: X(0.5), cy: Y(0.943), cap: Math.max(6, s * 0.038) };
  }
  if (s >= 120) {
    layout.title = { cx: X(0.285), cy: Y(0.049), cap: Math.max(5, s * 0.033) };
    layout.brand = { cx: X(0.737), cy: Y(0.053), cap: Math.max(7, s * 0.05) };
  }
  if (s >= 200) {
    const at = (fx: number, fy: number, turn: number, text: string) => ({ x: X(fx), y: Y(fy), turn, text });
    layout.side = {
      cap: Math.max(5.5, s * 0.026),
      marks: [at(0.027, 0.32, -1, "ADJUST"), at(0.04, 0.755, -1, "MODE"), at(0.974, 0.275, 1, "LIGHT"), at(0.974, 0.735, 1, "SEARCH")],
    };
  }
  return layout;
}

/** The map, with the status window beside it when the row is wide enough. */
function mapRow(layout: Layout, x0: number, y0: number, x1: number, y1: number, m: number, status: boolean): void {
  const h = y1 - y0;
  if (h < 22) return;
  const mapW = Math.min(x1 - x0, h * MAP_RATIO + 4);
  const room = x1 - x0 - mapW - m;
  if (status && room >= 34) {
    const top = y0 + h * 0.18;
    layout.status = edges(x0, top, x0 + room, y1 - h * 0.18);
    layout.map = edges(x1 - mapW, y0, x1, y1);
  } else layout.map = edges((x0 + x1 - mapW) / 2, y0, (x0 + x1 + mapW) / 2, y1);
}

/** Dial on the left at full height; a column of print, map, time window and print. */
function wide(box: Box, status: boolean): Layout {
  const m = Math.max(2, Math.round(box.h * 0.03));
  const big = box.h >= 150;
  const small = Math.max(5, box.h * 0.033);
  const label = big ? small + m : 0;
  const r = Math.min((box.h - m * 2 - label * 2) / (PLATE * 2), box.w * 0.2);
  const dialW = r * PLATE * 2;
  const colW = Math.min(box.w - dialW - m * 3, box.h * 1.3);
  const x0 = box.x + (box.w - dialW - colW - m) / 2;
  const x = x0 + dialW + m;
  const cx = x0 + dialW / 2;
  const cy = box.y + box.h / 2;
  const brandCap = box.h >= 120 ? Math.max(7, box.h * 0.05) : 0;
  const top = box.y + m + (brandCap ? brandCap + m : 0);
  const bottom = box.y + box.h - m - (big ? small * 1.2 + m : 0);
  const timeH = Math.min((bottom - top) * 0.48, colW * 0.34);
  const upper = timeH * UPPER;
  const layout: Layout = {
    dial: { cx, cy, r },
    time: edges(x, bottom - timeH, x + colW, bottom),
    date: edges(x + colW * 0.48, bottom - timeH - upper, x + colW, bottom - timeH),
  };
  mapRow(layout, x, top, x + colW, bottom - timeH - upper - m, m, big && status);
  if (brandCap) layout.brand = { cx: x + colW / 2, cy: box.y + m + brandCap / 2, cap: brandCap };
  if (big) {
    layout.title = { cx, cy: cy - r * PLATE - m - small / 2, cap: small };
    layout.badge = { cx, cy: cy + r * PLATE + m + small / 2, cap: small };
    layout.foot = { cx: x + colW / 2, cy: box.y + box.h - m - small * 0.6, cap: small * 1.1 };
  }
  return layout;
}

/** Parts stacked: print, dial, map, time window, print. */
function tall(box: Box, status: boolean): Layout {
  const m = Math.max(2, Math.round(box.w * 0.03));
  const w = box.w - m * 2;
  const x = box.x + m;
  const cx = box.x + box.w / 2;
  const titleCap = box.w >= 120 ? Math.max(6, box.w * 0.05) : 0;
  const footCap = box.w >= 150 ? Math.max(6, box.w * 0.045) : 0;
  const head = titleCap ? titleCap + m : 0;
  const foot = footCap ? footCap + m : 0;
  const timeH = w * 0.38;
  const upper = timeH * UPPER;
  const spare = box.h - m * 4 - head - foot - timeH - upper;
  let mapH = w * 0.4;
  if ((spare - mapH) / (PLATE * 2) < box.w * 0.24) mapH = 0;
  const r = Math.min(w / (PLATE * 2), (spare - mapH) / (PLATE * 2));
  if (r < 16) return timeOnly(box);
  const used = head + r * PLATE * 2 + (mapH ? mapH + m : 0) + m + upper + timeH + foot;
  let y = box.y + (box.h - used) / 2;
  const layout: Layout = { time: edges(0, 0, 1, 1), dial: { cx, cy: y + head + r * PLATE, r } };
  if (titleCap) layout.title = { cx, cy: y + titleCap / 2, cap: titleCap };
  y += head + r * PLATE * 2 + m;
  if (mapH) {
    mapRow(layout, x, y, x + w, y + mapH, m, status && box.w >= 130);
    y += mapH + m;
  }
  layout.date = edges(x + w * 0.48, y, x + w, y + upper);
  layout.time = edges(x, y + upper, x + w, y + upper + timeH);
  if (footCap) {
    layout.badge = { cx: x + w * 0.19, cy: y + upper * 0.45, cap: Math.max(5, upper * 0.3) };
    layout.foot = { cx, cy: y + upper + timeH + m + footCap / 2, cap: footCap };
  }
  return layout;
}

/** `status` leaves room for the MUTE, ALM and SIG window. */
export function layoutFor(box: Box, status: boolean): Layout {
  if (Math.min(box.w, box.h) < 70) return timeOnly(box);
  const ratio = box.w / box.h;
  if (ratio > 1.4) return wide(box, status);
  return ratio < 0.8 ? tall(box, status) : square(box, status);
}
