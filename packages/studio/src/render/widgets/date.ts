import type { DrawWidget } from "../types.ts";
import { clamp, content, lineRow, stack, type Row } from "../kit.ts";
import { MONTHS, WEEKDAYS, zonedTime } from "../time.ts";

/** A calendar page: weekday, a huge day number, month and year. Short wide boxes put them side by side. */
export const drawDate: DrawWidget<"date"> = (p, box, _widget, env) => {
  const t = zonedTime(env.now, env.settings);
  const inner = content(box);
  const weekday = (WEEKDAYS[t.weekday] ?? "").toUpperCase();
  const month = (MONTHS[t.month] ?? "").toUpperCase();
  const day = String(t.day);
  const wide = inner.w > inner.h * (inner.h < 50 ? 1.3 : 1.8);
  const side = wide ? { ...inner, w: inner.w * 0.58, x: inner.x + inner.w * 0.42 } : inner;
  const cap = Math.round(clamp(Math.min(inner.h * (wide ? 0.24 : 0.12), side.w * 0.13), 8, 60));
  const top = lineRow(p, side, [weekday, weekday.slice(0, 3)], cap, { weight: 700, color: p.palette.accent });
  const bottom = lineRow(p, side, [`${month} ${t.year}`, `${month.slice(0, 3)} ${t.year}`, month.slice(0, 3)], cap * 0.85, { weight: 600, color: p.palette.dim });
  const gap = cap * 0.8;
  const size = p.fit(day, wide ? inner.w * 0.4 : inner.w, wide ? inner.h * 0.9 : inner.h - cap * 1.85 - gap * 2, { weight: 700 });
  const number: Row = { h: p.capHeight(size), draw: (y) => p.text(day, inner.x + (wide ? inner.w * 0.21 : inner.w / 2), y, { size, weight: 700, align: "center" }) };
  if (!wide) return stack(inner, [top, number, bottom], gap);
  stack(inner, [number], 0);
  stack(side, [top, bottom], gap);
};
