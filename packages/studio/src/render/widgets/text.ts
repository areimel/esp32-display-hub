import type { Painter, TextStyle } from "../painter.ts";
import { content, message } from "../kit.ts";
import type { Box, DrawWidget } from "../types.ts";

const LEADING = 1.6; // line pitch as a share of the cap height

interface Fit { style: TextStyle; lines: string[] }

function layout(p: Painter, area: Box, text: string, size: number): Fit & { fits: boolean } {
  const style: TextStyle = { size, weight: 700 };
  const cap = p.capHeight(size);
  // Room below the last baseline for descenders.
  const maxLines = Math.floor((area.h - cap * 1.3) / (cap * LEADING)) + 1;
  const lines = p.wrap(text, area.w, Math.max(1, maxLines), style);
  const whole = text.split(/\s+/).every((word) => p.measure(word, style) <= area.w);
  const kept = lines.join(" ").replace(/\s+/g, "") === text.replace(/\s+/g, "");
  return { style, lines, fits: maxLines >= 1 && whole && kept };
}

/** The largest size at which the whole text fits; only very long text ends in an ellipsis. */
function fitText(p: Painter, area: Box, text: string): Fit {
  let lo = 11;
  let hi = Math.max(lo, Math.floor(area.h / 0.9));
  let best: Fit = layout(p, area, text, lo);
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const next = layout(p, area, text, mid);
    if (next.fits) { best = next; lo = mid + 1; } else hi = mid - 1;
  }
  return best;
}

export const drawText: DrawWidget<"text"> = (p, box, widget) => {
  const text = widget.text.trim();
  if (!text) return message(p, box, "Empty text", "Type something");
  const inner = content(box);
  const { style, lines } = fitText(p, inner, text);
  const cap = p.capHeight(style.size);
  const height = (lines.length - 1) * cap * LEADING + cap;
  const x = inner.x + { left: 0, center: inner.w / 2, right: inner.w }[widget.align];
  let y = inner.y + (inner.h - height) / 2;
  for (const line of lines) {
    p.text(line, x, y, { ...style, align: widget.align });
    y += cap * LEADING;
  }
};
