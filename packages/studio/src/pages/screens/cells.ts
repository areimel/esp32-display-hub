import type { LayoutId } from "@display-hub/core";

interface Area { x: number; y: number; w: number; h: number }

const ORDINALS = ["First", "Second", "Third", "Fourth"];

/** Names each cell by where it sits, which changes with the shape of the panel. */
export function cellNames(layout: LayoutId, boxes: readonly Area[]): string[] {
  if (boxes.length === 1) return ["Whole screen"];
  const centre = (b: Area) => ({ x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) });
  const points = boxes.map(centre);
  if (layout === "hero") {
    const [, a, b] = points;
    const stacked = a && b && Math.abs(a.x - b.x) < Math.abs(a.y - b.y);
    return ["Large", ...(stacked ? ["Small top", "Small bottom"] : ["Small left", "Small right"])];
  }
  const xs = [...new Set(points.map((p) => p.x))].sort((a, b) => a - b);
  const ys = [...new Set(points.map((p) => p.y))].sort((a, b) => a - b);
  if (boxes.length === 4 && xs.length === 1) return ORDINALS.slice(0, 4);
  return points.map((p) => {
    const row = ys.length > 1 ? (p.y === ys[0] ? "Top" : "Bottom") : "";
    const column = xs.length > 1 ? (p.x === xs[0] ? "left" : "right") : "";
    const name = `${row} ${column}`.trim();
    return name.charAt(0).toUpperCase() + name.slice(1);
  });
}
