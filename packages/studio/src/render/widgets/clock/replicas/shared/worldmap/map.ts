// The small LCD world map of the watch replicas: all land, with one time zone lit.
import type { Painter } from "../../../../../painter.ts";
import type { Box } from "../../../../../types.ts";
import { EQUATOR_Y, GRID_X, GRID_Y, WORLD, WORLD_HEIGHT, WORLD_WIDTH } from "./world.generated.ts";

export interface MapStyle { land: string; zone: string; grid?: string }
/** Width divided by height of the map art. */
export const MAP_RATIO = WORLD_WIDTH / WORLD_HEIGHT;

/** A lit piece is never drawn smaller than this many pixels a side. */
const MIN_MARK = 2;

interface Ring { points: [number, number][]; cx: number; cy: number; thin: number }
interface World {
  land: Ring[];
  zones: Map<number, Ring[]>;
  countries: Map<number, string[]>;
  coast?: [number, number, number, number][];
}

function parseRing(text: string): Ring {
  const n = (text.match(/-?\d+/g) ?? []).map(Number);
  let x = 0;
  let y = 0;
  const points: [number, number][] = [];
  for (let i = 0; i + 1 < n.length; i += 2) {
    x += n[i]!;
    y += n[i + 1]!;
    points.push([x, y]);
  }
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { points, cx: (left + right) / 2, cy: (top + bottom) / 2, thin: Math.min(right - left, bottom - top) };
}

type Point = [number, number];

/** The vertices that lie inside the edge from a to b, in order along it. */
function between([ax, ay]: Point, [bx, by]: Point, all: Point[]): Point[] {
  const [dx, dy] = [bx - ax, by - ay];
  const length = dx * dx + dy * dy;
  const along = ([x, y]: Point): number => ((x - ax) * dx + (y - ay) * dy) / length;
  return all
    .filter(([x, y]) => {
      if (x < Math.min(ax, bx) - 1 || x > Math.max(ax, bx) + 1 || y < Math.min(ay, by) - 1 || y > Math.max(ay, by) + 1) return false;
      const t = along([x, y]);
      return t > 0 && t < 1 && (dx * (y - ay) - dy * (x - ax)) ** 2 <= 0.6 * length;
    })
    .sort((p, q) => along(p) - along(q));
}

/** Edges that only one ring has are coast. Borders between two pieces are shared, so they drop out. */
function coastOf(rings: Ring[]): NonNullable<World["coast"]> {
  const all = [...new Map(rings.flatMap((r) => r.points).map((p) => [String(p), p])).values()];
  const edges = new Map<string, [number, number, number, number] | null>();
  for (const { points } of rings) {
    points.forEach((to, i) => {
      // One side of a border may have more vertices than the other, so split at all of them.
      let from = points[(i || points.length) - 1]!;
      for (const next of [...between(from, to, all), to]) {
        const [px, py] = from;
        const [x, y] = next;
        const key = px < x || (px === x && py < y) ? `${px},${py},${x},${y}` : `${x},${y},${px},${py}`;
        edges.set(key, edges.has(key) ? null : [px, py, x, y]);
        from = next;
      }
    });
  }
  return [...edges.values()].filter((edge) => edge !== null);
}

let parsed: World | undefined;
/** The map is redrawn every second, so the text is read only once. */
function world(): World {
  if (parsed) return parsed;
  const land: Ring[] = [];
  const zones = new Map<number, Ring[]>();
  const countries = new Map<number, string[]>();
  for (const [id, byOffset] of Object.entries(WORLD)) {
    for (const [key, text] of Object.entries(byOffset)) {
      const offset = Number(key);
      const rings = text.split("z").filter(Boolean).map(parseRing);
      land.push(...rings);
      zones.set(offset, [...(zones.get(offset) ?? []), ...rings]);
      countries.set(offset, [...(countries.get(offset) ?? []), id]);
    }
  }
  parsed = { land, zones, countries };
  return parsed;
}

/** The ids (ISO A2) of the countries with land at this offset, in minutes. */
export function litCountries(offset: number): string[] {
  return [...(world().countries.get(offset) ?? [])];
}

interface Fit { x: number; y: number; scale: number }

function fill(p: Painter, rings: Ring[], at: Fit, color: string): void {
  const { ctx } = p;
  ctx.beginPath();
  for (const { points } of rings) {
    for (const [i, [px, py]] of points.entries()) {
      if (i === 0) ctx.moveTo(at.x + px * at.scale, at.y + py * at.scale);
      else ctx.lineTo(at.x + px * at.scale, at.y + py * at.scale);
    }
    ctx.closePath();
  }
  ctx.fillStyle = color;
  ctx.fill();
}

/** Pieces thinner than the smallest mark also get a square on whole pixels, so they can be seen. */
function marks(p: Painter, rings: Ring[], at: Fit, color: string): void {
  for (const ring of rings) {
    if (ring.thin * at.scale >= MIN_MARK) continue;
    const x = Math.round(at.x + ring.cx * at.scale - MIN_MARK / 2);
    const y = Math.round(at.y + ring.cy * at.scale - MIN_MARK / 2);
    p.rect({ x, y, w: MIN_MARK, h: MIN_MARK }, color);
  }
}

/** Dotted meridians and parallels and a solid equator, across the whole box. */
function grid(p: Painter, box: Box, at: Fit, color: string): void {
  const dot = Math.max(1, Math.round((WORLD_WIDTH * at.scale) / 300));
  const step = dot * 3;
  for (const gx of GRID_X) {
    const x = Math.round(at.x + gx * at.scale);
    if (x < box.x || x + dot > box.x + box.w) continue;
    for (let y = box.y; y + dot <= box.y + box.h; y += step) p.rect({ x, y, w: dot, h: dot }, color);
  }
  for (const gy of GRID_Y) {
    const y = Math.round(at.y + gy * at.scale);
    for (let x = box.x; x + dot <= box.x + box.w; x += step) p.rect({ x, y, w: dot, h: dot }, color);
  }
  p.rect({ x: box.x, y: Math.round(at.y + EQUATOR_Y * at.scale), w: box.w, h: dot }, color);
}

/** Draws the map centred in `box`, lighting the land at `offset` minutes from UTC. */
export function worldMap(p: Painter, box: Box, offset: number, style: MapStyle): void {
  const scale = Math.min(box.w / WORLD_WIDTH, box.h / WORLD_HEIGHT);
  if (!(scale > 0)) return;
  const at: Fit = { x: box.x + (box.w - WORLD_WIDTH * scale) / 2, y: box.y + (box.h - WORLD_HEIGHT * scale) / 2, scale };
  const data = world();
  const { land, zones } = data;
  if (p.mono) {
    const { ctx } = p;
    ctx.beginPath();
    for (const [x0, y0, x1, y1] of (data.coast ??= coastOf(land))) {
      ctx.moveTo(at.x + x0 * scale, at.y + y0 * scale);
      ctx.lineTo(at.x + x1 * scale, at.y + y1 * scale);
    }
    ctx.strokeStyle = style.land;
    ctx.lineWidth = 1;
    ctx.stroke();
  } else {
    fill(p, land, at, style.land);
  }
  if (style.grid) grid(p, box, at, style.grid);
  const lit = zones.get(offset) ?? [];
  fill(p, lit, at, style.zone);
  marks(p, lit, at, style.zone);
}
