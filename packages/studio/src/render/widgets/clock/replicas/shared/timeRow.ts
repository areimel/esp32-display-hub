// The main time of an LCD watch: hours and minutes, then smaller seconds on the same baseline.
import type { Painter } from "../../../../painter.ts";
import { clockText, pad2, type ZonedTime } from "../../../../time.ts";
import type { Box } from "../../../../types.ts";
import { lcdText, lcdWidth } from "./segments.ts";

export interface TimeRowStyle {
  hour24: boolean;
  seconds: boolean;
  /** Room left of the hours for a P or PM sign in 12 h, as a share of the digit height. */
  mark: number;
  color: string;
}

const SMALL = 0.76; // the seconds, as a share of the digit height
const LEAST_CAP = 11; // below this the row gives up its seconds to keep the time readable

/** Draws the row centred in `win`. Returns the digit height and the left edge, for the face's own sign. */
export function timeRow(p: Painter, win: Box, t: ZonedTime, style: TimeRowStyle): { cap: number; x: number; y: number } {
  const { hours, minutes } = clockText(t, style.hour24);
  const mark = style.hour24 ? 0 : style.mark;
  const widths = (seconds: boolean) => mark + lcdWidth("88:88", 1) + (seconds ? 0.18 + lcdWidth("88", SMALL) : 0);
  const fit = (seconds: boolean) => Math.min(win.h * 0.72, (win.w * 0.92) / widths(seconds));
  const seconds = style.seconds && fit(true) >= LEAST_CAP;
  const cap = fit(seconds);
  const x = win.x + (win.w - widths(seconds) * cap) / 2;
  const y = Math.round(win.y + (win.h - cap) / 2);
  const start = x + mark * cap;
  const text = `${hours}:${minutes}`;
  // Hours are right-aligned in two places, so the colon never moves.
  lcdText(p, text, start + lcdWidth("88:88", cap) - lcdWidth(text, cap), y, cap, style.color);
  if (seconds) lcdText(p, pad2(t.second), start + lcdWidth("88:88", cap) + cap * 0.18, y + cap * (1 - SMALL), cap * SMALL, style.color);
  return { cap, x, y };
}
