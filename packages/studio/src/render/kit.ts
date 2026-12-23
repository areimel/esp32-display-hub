import type { Painter, TextStyle } from "./painter.ts";
import { inset, padFor } from "./painter.ts";
import type { Box } from "./types.ts";

export const clamp = (value: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, value));
export const content = (box: Box): Box => inset(box, padFor(box));

/** Font size whose capitals are `cap` pixels tall. */
export const sizeFor = (cap: number): number => Math.round(cap / 0.7);

export interface Row { h: number; draw: (y: number) => void }

/** Rows stacked with `gap` between them and centred in the box's height. */
export function stack(box: Box, rows: Row[], gap: number): void {
  let y = box.y + (box.h - rows.reduce((sum, r) => sum + r.h, 0) - gap * (rows.length - 1)) / 2;
  for (const row of rows) {
    row.draw(Math.round(y));
    y += row.h + gap;
  }
}

/** A single centred line that takes the first candidate fitting `maxW`, else cuts the last one. */
export function lineRow(p: Painter, box: Box, texts: string[], cap: number, style: Omit<TextStyle, "size">): Row {
  const sized: TextStyle = { ...style, size: sizeFor(cap), align: "center" };
  const text = texts.find((t) => p.measure(t, sized) <= box.w) ?? p.ellipsize(texts.at(-1) ?? "", box.w, sized);
  return { h: p.capHeight(sized.size), draw: (y) => p.text(text, box.x + box.w / 2, y, sized) };
}

/** A label that shrinks a little, then breaks onto two lines, rather than being cut. */
export function labelRows(p: Painter, x: number, maxW: number, text: string, cap: number, style: Omit<TextStyle, "size">): Row[] {
  const fitted = p.fit(text, maxW, cap, style);
  const size = p.capHeight(fitted) >= cap * 0.72 ? fitted : sizeFor(Math.max(7, cap * 0.85));
  const sized = { ...style, size };
  return p.wrap(text, maxW, 2, sized).map((line) => ({ h: p.capHeight(size), draw: (y) => p.text(line, x, y, sized) }));
}

/** Inverted chip such as STALE, right-aligned at `right`. Returns its width. */
export function chip(p: Painter, text: string, right: number, y: number, cap: number): number {
  const style: TextStyle = { size: sizeFor(cap), weight: 700 };
  const pad = Math.max(2, Math.round(cap * 0.35));
  const w = Math.ceil(p.measure(text, style)) + pad * 2;
  p.rect({ x: Math.round(right - w), y: Math.round(y - pad), w, h: Math.round(cap + pad * 2) }, p.palette.alert);
  p.text(text, right - w + pad, y, { ...style, color: p.palette.bg });
  return w;
}

/** Small accent title with a rule under it. Returns the height it used. */
export function header(p: Painter, box: Box, title: string, cap: number, tag?: string): number {
  const style: TextStyle = { size: sizeFor(cap), weight: 700, color: p.palette.accent };
  const tagW = tag ? chip(p, tag, box.x + box.w, box.y, cap * 0.85) + cap : 0;
  p.text(p.ellipsize(title.toUpperCase(), box.w - tagW, style), box.x, box.y, style);
  const rule = Math.round(box.y + cap * 1.55);
  p.rect({ x: box.x, y: rule, w: box.w, h: cap >= 20 ? 2 : 1 });
  return Math.round(cap * 2.15);
}

/** A friendly centred state ("Set a location"): a title that wraps to two lines, and a hint if it fits. */
export function message(p: Painter, box: Box, title: string, hint?: string): void {
  const inner = content(box);
  let cap = clamp(Math.min(inner.h * 0.2, inner.w * 0.11), 7, 46);
  const style = (): TextStyle => ({ size: sizeFor(cap), weight: 700, align: "center" });
  while (cap > 7 && title.split(" ").some((word) => p.measure(word, style()) > inner.w)) cap -= 1;
  const titleStyle = style();
  const rows: Row[] = p.wrap(title, inner.w, 2, titleStyle).map((line) => ({
    h: cap,
    draw: (y) => p.text(line, inner.x + inner.w / 2, y, titleStyle),
  }));
  const hintCap = Math.max(7, cap * 0.6);
  if (hint && inner.h > cap * rows.length + hintCap * 4) rows.push(lineRow(p, inner, [hint], hintCap, { color: p.palette.dim }));
  const bar = Math.max(2, Math.round(cap * 0.18));
  if (inner.h > cap * 5) rows.unshift({ h: bar, draw: (y) => p.rect({ x: Math.round(inner.x + inner.w / 2 - cap), y, w: Math.round(cap * 2), h: bar }, p.palette.accent) });
  stack(inner, rows, cap * 0.6);
}
