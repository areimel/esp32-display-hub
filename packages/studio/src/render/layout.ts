import type { LayoutId, Panel } from "@display-hub/core";
import type { Box } from "./types.ts";

/** Where content may go: the whole panel, or the square inside a round one (as firmware Layout.h). */
export function contentBox(panel: Panel): Box {
  if (!panel.round) return { x: 0, y: 0, w: panel.w, h: panel.h };
  const side = Math.floor(Math.min(panel.w, panel.h) / Math.SQRT2);
  return { x: Math.floor((panel.w - side) / 2), y: Math.floor((panel.h - side) / 2), w: side, h: side };
}

export const gutterFor = (area: Box): number => Math.max(4, Math.round(Math.min(area.w, area.h) * 0.02));

/** Split one side into parts proportional to `weights`, with `gap` between them; whole pixels only. */
function split(box: Box, axis: "x" | "y", weights: number[], gap: number): Box[] {
  const size = axis === "x" ? box.w : box.h;
  const free = size - gap * (weights.length - 1);
  const total = weights.reduce((a, b) => a + b, 0);
  let used = 0;
  let sum = 0;
  return weights.map((weight, i) => {
    sum += weight;
    const end = Math.round((free * sum) / total);
    const start = used + i * gap;
    const length = end - used;
    used = end;
    return axis === "x" ? { ...box, x: box.x + start, w: length } : { ...box, y: box.y + start, h: length };
  });
}

const grid = (area: Box, gap: number): Box[] =>
  split(area, "y", [1, 1], gap).flatMap((row) => split(row, "x", [1, 1], gap));

/**
 * One box per layout cell, in cell order.
 * - `columns` is side by side, but stacks on portrait panels where halves would be slivers.
 * - `rows` always stacks: it is what the user asked for, and every widget copes with a short box.
 * - `hero` puts the large cell left (landscape) or on top (square and portrait).
 * - narrow portrait panels stack `hero` and `quarters` in one column.
 */
export function cellBoxes(layout: LayoutId, panel: Panel): Box[] {
  const area = contentBox(panel);
  const gap = gutterFor(area);
  const portrait = area.h > area.w;
  const narrow = area.w < 220 && area.h > area.w * 1.5;
  switch (layout) {
    case "full":
      return [area];
    case "columns":
      return split(area, portrait ? "y" : "x", [1, 1], gap);
    case "rows":
      return split(area, "y", [1, 1], gap);
    case "hero": {
      if (area.w >= area.h * 1.15) {
        const [main, side] = split(area, "x", [62, 38], gap) as [Box, Box];
        return [main, ...split(side, "y", [1, 1], gap)];
      }
      if (narrow) return split(area, "y", [2, 1, 1], gap);
      const [main, under] = split(area, "y", [58, 42], gap) as [Box, Box];
      return [main, ...split(under, "x", [1, 1], gap)];
    }
    case "quarters":
      return narrow ? split(area, "y", [1, 1, 1, 1], gap) : grid(area, gap);
  }
}
