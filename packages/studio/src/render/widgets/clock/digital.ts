import type { Painter, TextStyle } from "../../painter.ts";
import { clamp, content, lineRow, sizeFor, stack, type Row } from "../../kit.ts";
import { clockText, dateTexts, pad2, type ClockText, type ZonedTime } from "../../time.ts";
import type { Box } from "../../types.ts";

const big: Omit<TextStyle, "size"> = { weight: 700 };

/** "10:08" with an accent colon and, in 12 h, a small AM/PM hung from the cap line. */
function wideRow(p: Painter, box: Box, t: ClockText, maxCap: number): Row {
  const at100 = (text: string) => p.measure(text, { ...big, size: 100 }) / 100;
  const suffixShare = 0.3;
  const units = at100(`${t.hours}:${t.minutes}`) + (t.suffix ? at100(t.suffix) * suffixShare + 0.05 : 0);
  const size = Math.max(10, Math.floor(Math.min(maxCap / 0.7, box.w / units)));
  return {
    h: p.capHeight(size),
    draw: (y) => {
      let x = box.x + (box.w - units * size) / 2;
      for (const [text, color] of [[t.hours, p.palette.ink], [":", p.palette.accent], [t.minutes, p.palette.ink]] as const) {
        p.text(text, x, y, { ...big, size, color });
        x += p.measure(text, { ...big, size });
      }
      if (t.suffix) p.text(t.suffix, x + size * 0.05, y, { ...big, size: Math.round(size * suffixShare), color: p.palette.accent });
    },
  };
}

/** Hours over minutes, for boxes much taller than wide. */
function tallRows(p: Painter, box: Box, t: ClockText, maxCap: number): Row[] {
  const size = p.fit("00", box.w, maxCap / 2.15, big);
  return [[pad2(Number(t.hours)), p.palette.ink], [t.minutes, p.palette.accent]].map(([text, color]) => ({
    h: p.capHeight(size),
    draw: (y) => p.text(text!, box.x + box.w / 2, y, { ...big, size, color, align: "center" }),
  }));
}

export function drawDigital(p: Painter, box: Box, time: ZonedTime, hour24: boolean, showDate: boolean): void {
  const inner = content(box);
  const t = clockText(time, hour24);
  const tall = inner.h > inner.w * 1.15;
  const dateCap = showDate ? Math.round(clamp(Math.min(inner.h * 0.11, inner.w * 0.09), 8, 46)) : 0;
  const gap = Math.round(clamp(inner.h * 0.07, 4, 40));
  const room = inner.h - (dateCap ? dateCap + gap : 0);
  const rows = tall ? tallRows(p, inner, t, room - gap) : [wideRow(p, inner, t, room)];
  if (dateCap) {
    const dates = dateTexts(time);
    const texts = tall && t.suffix ? dates.map((d) => `${t.suffix} · ${d}`).concat(dates) : dates;
    rows.push(lineRow(p, inner, texts, p.capHeight(sizeFor(dateCap)), { weight: 600, color: p.palette.dim }));
  }
  stack(inner, rows, gap);
}
