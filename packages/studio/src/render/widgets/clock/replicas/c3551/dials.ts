// The two analog windows: home time with segmented hands, and the round seconds graph.
import type { Painter } from "../../../../painter.ts";
import type { ZonedTime } from "../../../../time.ts";
import type { Box } from "../../../../types.ts";
import { polar, type Dial } from "../../dial.ts";
import type { Colors } from "./colors.ts";

/** A straight piece along `turn`, from radius `from` to `to`, `w0` wide at the start and `w1` at the end. */
function wedge(p: Painter, d: Dial, turn: number, from: number, to: number, w0: number, w1: number, color: string): void {
  const side = (at: number, half: number): [number, number] => {
    const [x, y] = polar(d, turn, at);
    return [x + Math.cos(turn * Math.PI * 2) * half, y + Math.sin(turn * Math.PI * 2) * half];
  };
  p.polygon([side(from, -w0 / 2), side(from, w0 / 2), side(to, w1 / 2), side(to, -w1 / 2)], color);
}

export function handsWindow(p: Painter, win: Box, t: ZonedTime, c: Colors, seconds: boolean): void {
  const r = Math.min(win.w, win.h) * 0.485;
  // The centre sits so that the printed crosshair covers whole pixels.
  const hair = Math.max(1, Math.round(r * 0.014));
  const centre = (at: number) => Math.round(at - hair / 2) + hair / 2;
  const d: Dial = { cx: centre(win.x + win.w / 2), cy: centre(win.y + win.h / 2), r };
  const width = (share: number, least: number) => Math.max(least, r * share);

  // LCD segments first: the print lies on the glass above them.
  const minute = t.minute / 60;
  wedge(p, d, minute, r * 0.14, r * 0.62, width(0.02, 1), width(0.065, 2.4), c.segment);
  wedge(p, d, minute, r * 0.66, r * 0.79, width(0.065, 2.4), width(0.07, 2.4), c.segment);
  wedge(p, d, minute, r * 0.83, r * 0.97, width(0.07, 2.4), width(0.075, 2.4), c.segment);
  wedge(p, d, ((t.hour % 12) + t.minute / 60) / 12, r * 0.14, r * 0.62, width(0.04, 1.5), width(0.105, 3.5), c.segment);
  if (seconds) wedge(p, d, t.second / 60, r * 0.67, r * 0.95, width(0.075, 2), width(0.075, 2), c.segment);

  const tick = width(0.042, 1);
  for (let i = 0; i < 12; i++) {
    if (i === 0) {
      for (const dx of [-1, 1]) {
        const shifted = { ...d, cx: d.cx + dx * Math.max(1.5, r * 0.038) };
        wedge(p, shifted, 0, r * 0.78, r, tick * 0.85, tick * 0.85, c.ink);
      }
    } else wedge(p, d, i / 12, r * 0.8, r, tick, tick, c.ink);
  }
  for (let i = 0; i < 4; i++) wedge(p, d, i / 4, 0, r * 0.74, hair, hair, c.ink);
  const half = Math.max(3, r * 0.17);
  p.rect({ x: d.cx - half, y: d.cy - half, w: half * 2, h: half * 2 }, c.ink);
  p.circle(d.cx, d.cy, Math.max(1.5, half * 0.62), { fill: c.lcd });
}

/** Which of the 10 wedges are lit: they fill for ten seconds, then clear for ten. */
export function litWedges(second: number): number[] {
  const n = second % 10;
  const filling = Math.floor(second / 10) % 2 === 0;
  return Array.from({ length: filling ? n : 10 - n }, (_, i) => (filling ? i : n + i));
}

export function secondsDial(p: Painter, d: Dial, second: number, c: Colors): void {
  const { cx, cy, r } = d;
  const hub = r * 0.34;
  p.circle(cx, cy, r, { fill: c.lcd });
  const gap = Math.max(0.5, r * 0.022); // half the space between two lit wedges
  for (const i of litWedges(second)) {
    const from = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const to = from + Math.PI / 5;
    p.ctx.beginPath();
    p.ctx.arc(cx, cy, r, from + gap / r, to - gap / r);
    p.ctx.arc(cx, cy, hub, to - gap / hub, from + gap / hub, true);
    p.ctx.closePath();
    p.ctx.fillStyle = c.segment;
    p.ctx.fill();
  }
  p.circle(cx, cy, hub, { fill: c.glass });
  for (let i = 0; i < 10; i++) p.line(...polar(d, i / 10, r * 1.09), ...polar(d, i / 10, r * 1.19), Math.max(1, r * 0.04), c.print);
}
