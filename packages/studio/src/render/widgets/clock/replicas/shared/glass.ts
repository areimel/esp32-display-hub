// The glass of a watch: LCD windows cut into it and the lettering printed on it.
import { sizeFor } from "../../../../kit.ts";
import { TEXT_FONT, type Painter } from "../../../../painter.ts";
import type { Box } from "../../../../types.ts";

/** A box from its edges, on whole pixels so window edges stay crisp. */
export function edges(x0: number, y0: number, x1: number, y1: number): Box {
  const x = Math.round(x0);
  const y = Math.round(y0);
  return { x, y, w: Math.max(1, Math.round(x1) - x), h: Math.max(1, Math.round(y1) - y) };
}

/** The one window of a box too small for more than the time. */
export function loneWindow(box: Box): Box {
  const m = Math.max(1, Math.round(Math.min(box.w, box.h) * 0.04));
  const w = Math.min(box.w - m * 2, box.h * 4);
  const h = Math.min(box.h - m * 2, box.w * 0.6);
  const x = box.x + (box.w - w) / 2;
  const y = box.y + (box.h - h) / 2;
  return edges(x, y, x + w, y + h);
}

/** An LCD window with cut corners; the bottom one keeps its lower corners square. */
export function pane(p: Painter, b: Box, color: string, squareBottom = false): void {
  const cut = Math.round(Math.min(b.w, b.h) * 0.08);
  const low = squareBottom ? 0 : cut;
  const [x1, y1] = [b.x + b.w, b.y + b.h];
  p.polygon([[b.x + cut, b.y], [x1 - cut, b.y], [x1, b.y + cut], [x1, y1 - low], [x1 - low, y1], [b.x + low, y1], [b.x, y1 - low], [b.x, b.y + cut]], color);
}

/** Printed lettering on the glass, centred on a point; `turn` in quarter circles, `stretch` widens it. */
export function print(p: Painter, text: string, cx: number, cy: number, cap: number, color: string, turn = 0, stretch = 1): void {
  if (cap < 5) return;
  p.ctx.save();
  p.ctx.translate(Math.round(cx), Math.round(cy));
  p.ctx.rotate((turn * Math.PI) / 2);
  p.ctx.scale(stretch, 1);
  p.text(text, 0, -cap / 2, { size: sizeFor(cap), weight: 700, font: TEXT_FONT, color, align: "center" });
  p.ctx.restore();
}

/** Width of printed lettering at cap height `cap`. */
export const printWidth = (p: Painter, text: string, cap: number, stretch = 1): number =>
  p.measure(text, { size: sizeFor(cap), weight: 700, font: TEXT_FONT }) * stretch;
