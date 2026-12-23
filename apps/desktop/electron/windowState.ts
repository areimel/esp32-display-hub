export interface Bounds { x: number; y: number; width: number; height: number }

export const DEFAULT_SIZE = { width: 1200, height: 800 };
export const MIN_SIZE = { width: 800, height: 560 };

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/**
 * Where to open the window: the saved place when enough of it is still on a screen to grab,
 * otherwise the saved size wherever the system puts it (a monitor may have gone).
 */
export function restoreBounds(saved: unknown, areas: Bounds[]): Partial<Bounds> & { width: number; height: number } {
  const b = saved as Partial<Bounds> | null;
  if (!b || !finite(b.width) || !finite(b.height)) return DEFAULT_SIZE;
  const size = { width: Math.max(MIN_SIZE.width, b.width), height: Math.max(MIN_SIZE.height, b.height) };
  const { x, y } = b;
  if (!finite(x) || !finite(y)) return size;
  const visible = areas.some((a) =>
    Math.min(x + size.width, a.x + a.width) - Math.max(x, a.x) >= 100 && y >= a.y - 10 && y <= a.y + a.height - 40);
  return visible ? { x, y, ...size } : size;
}
