// The round dial: home time in LCD pieces on a disc, inside a printed minute ring.
import type { Painter } from "../../../../painter.ts";
import { pad2, type ZonedTime } from "../../../../time.ts";
import { polar, type Dial } from "../../dial.ts";
import { print } from "../shared/glass.ts";
import { wedge } from "../shared/wedge.ts";
import type { Colors } from "./colors.ts";
import { PLATE } from "./layout.ts";

/** The square mounting plate with its four screws, behind the ring. */
function plate(p: Painter, d: Dial, c: Colors): void {
  const h = d.r * PLATE;
  const cut = h * 0.16;
  const [x0, y0, x1, y1] = [d.cx - h, d.cy - h, d.cx + h, d.cy + h];
  p.polygon([[x0 + cut, y0], [x1 - cut, y0], [x1, y0 + cut], [x1, y1 - cut], [x1 - cut, y1], [x0 + cut, y1], [x0, y1 - cut], [x0, y0 + cut]], c.plate);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) p.circle(d.cx + sx * d.r * 0.83, d.cy + sy * d.r * 0.83, d.r * 0.065, { fill: c.ring });
}

/** How many numerals the ring has room for, and the radius of the LCD disc. */
export function ringStyle(r: number): { every: number; disc: number } {
  if (r >= 46) return { every: 5, disc: 0.67 };
  if (r >= 34) return { every: 15, disc: 0.68 };
  return { every: 0, disc: 0.82 };
}

/** Numerals stand with their feet to the centre, turned over in the lower half. */
function numerals(p: Painter, d: Dial, every: number, c: Colors): void {
  const cap = Math.max(5.5, d.r * 0.125);
  for (let i = 0; i < 60; i += every) {
    const turn = i / 60;
    const [x, y] = polar(d, turn, d.r - cap * 0.66);
    const flip = turn > 0.25 && turn < 0.75 ? 0.5 : 0;
    print(p, pad2(i || 60), x, y, cap, c.print, (turn - flip) * 4, 1.05);
  }
}

function ring(p: Painter, d: Dial, c: Colors): void {
  const { every, disc } = ringStyle(d.r);
  p.circle(d.cx, d.cy, d.r, { fill: c.ring });
  if (p.mono) p.circle(d.cx, d.cy, d.r, { stroke: c.print, width: 1 });
  const from = d.r * (every ? disc + 0.04 : disc + 0.03);
  const to = d.r * (every ? 0.79 : 0.97);
  const thin = Math.max(0.8, d.r * 0.016);
  const bold = Math.max(1.2, d.r * 0.036);
  for (let i = 0; i < 60; i++) {
    if (i % 15 === 0) wedge(p, d, i / 60, from, to, bold * 2.2, bold * 2.2, c.print);
    else if (i % 5 === 0) wedge(p, d, i / 60, from, to, bold, bold, c.print);
    else if (d.r >= 34) wedge(p, d, i / 60, from + (to - from) * 0.25, to - (to - from) * 0.15, thin, thin, c.print);
  }
  if (every) numerals(p, d, every, c);
}

export function dial(p: Painter, d: Dial, t: ZonedTime, c: Colors): void {
  if (!p.mono && d.r >= 30) plate(p, d, c);
  ring(p, d, c);
  const r = d.r * ringStyle(d.r).disc;
  p.circle(d.cx, d.cy, r, { fill: c.lcd });
  const width = (share: number, least: number) => Math.max(least, r * share);
  const face: Dial = { cx: d.cx, cy: d.cy, r };

  // Printed crosshair and inner circle.
  const hair = width(0.014, 0.7);
  if (r >= 16) {
    for (let i = 0; i < 4; i++) wedge(p, face, i / 4, 0, r, hair, hair, c.ink);
    p.circle(d.cx, d.cy, r * 0.82, { stroke: c.ink, width: hair });
  }
  p.circle(d.cx, d.cy, r * 0.31, { fill: c.ink });

  // Hour: one piece. Minute: that band and a second piece outside the circle.
  const minute = t.minute / 60;
  const hour = ((t.hour % 12) + t.minute / 60) / 12;
  wedge(p, face, hour, r * 0.39, r * 0.77, width(0.06, 1.3), width(0.115, 2.6), c.ink);
  wedge(p, face, minute, r * 0.39, r * 0.77, width(0.04, 1), width(0.085, 2), c.ink);
  wedge(p, face, minute, r * 0.855, r * 0.99, width(0.095, 2), width(0.095, 2), c.ink);
  if (!p.mono) wedge(p, face, t.second / 60, r * 0.855, r * 0.99, width(0.065, 1.4), width(0.065, 1.4), c.ink);
}
