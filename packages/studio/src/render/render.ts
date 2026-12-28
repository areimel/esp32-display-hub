import type { Panel, Scene, Settings, ThemeId, Widget, WidgetData } from "@display-hub/core";
import { toOneBit } from "./dither.ts";
import { message } from "./kit.ts";
import { cellBoxes, contentBox, gutterFor } from "./layout.ts";
import { monoPalettes, Painter, palettes, padFor, type Ctx } from "./painter.ts";
import type { Box, DrawEnv, DrawWidget, WidgetRegistry } from "./types.ts";
import { widgets } from "./widgets/index.ts";

export interface RenderInput {
  scene: Scene;
  panel: Panel;
  settings: Settings;
  data: WidgetData;
  now: number;
  images?: DrawEnv["images"];
}

function reset(ctx: Ctx): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash([]);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

/** A cell's box and the colours it is drawn with. An empty cell has the panel's. */
interface Placed { box: Box; theme: ThemeId }

/** Hairlines in the gutters between neighbouring cells of one theme; pieces of one gutter join into one line. */
function dividers(cells: Placed[], painterFor: (theme: ThemeId) => Painter, gap: number, thickness: number): void {
  const lines = new Map<string, { theme: ThemeId; vertical: boolean; at: number; from: number; to: number; inset: number }>();
  const mid = Math.floor((gap - thickness) / 2);
  const add = (theme: ThemeId, vertical: boolean, at: number, from: number, to: number, inset: number) => {
    if (to <= from) return;
    const key = `${theme}:${vertical}:${at}`;
    const line = lines.get(key);
    if (!line) lines.set(key, { theme, vertical, at, from, to, inset });
    else Object.assign(line, { from: Math.min(line.from, from), to: Math.max(line.to, to) });
  };
  for (const { box: a, theme } of cells) {
    for (const { box: b, theme: other } of cells) {
      // Where the colours differ, the change of colour is the divider.
      if (theme !== other) continue;
      if (b.x === a.x + a.w + gap) add(theme, true, a.x + a.w + mid, Math.max(a.y, b.y), Math.min(a.y + a.h, b.y + b.h), padFor(a));
      if (b.y === a.y + a.h + gap) add(theme, false, a.y + a.h + mid, Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w), padFor(a));
    }
  }
  for (const { theme, vertical, at, from, to, inset } of lines.values()) {
    const [start, length] = [from + inset, to - from - inset * 2];
    painterFor(theme).rect(vertical ? { x: at, y: start, w: thickness, h: length } : { x: start, y: at, w: length, h: thickness });
  }
}

/**
 * A cell's share of the background: out to the middle of the gutters around it, and to the edge of
 * the content area (the panel's edge, except on round panels).
 */
function ground(box: Box, area: Box, gap: number): Box {
  const before = Math.ceil(gap / 2);
  const after = gap - before;
  const x = box.x === area.x ? box.x : box.x - before;
  const y = box.y === area.y ? box.y : box.y - before;
  const right = box.x + box.w === area.x + area.w ? area.x + area.w : box.x + box.w + after;
  const bottom = box.y + box.h === area.y + area.h ? area.y + area.h : box.y + box.h + after;
  return { x, y, w: right - x, h: bottom - y };
}

function drawCell(p: Painter, box: Box, widget: Widget, env: DrawEnv, registry: WidgetRegistry): void {
  const { ctx } = p;
  const clipped = (draw: () => void) => {
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.clip();
      draw();
    } finally {
      ctx.restore();
    }
  };
  try {
    clipped(() => (registry[widget.type] as DrawWidget<typeof widget.type>)(p, box, widget, env));
  } catch (error) {
    // One broken widget must not take the whole frame down.
    console.error(`widget ${widget.type} failed`, error);
    clipped(() => {
      p.rect(box, p.palette.bg);
      message(p, box, "Cannot draw this");
    });
  }
}

/** Draw a scene at one canvas pixel per device pixel. The canvas must be `panel.w` by `panel.h`. */
export function renderScene(ctx: Ctx, input: RenderInput, registry: WidgetRegistry = widgets): void {
  const { scene, panel, settings, data, now, images = new Map() } = input;
  const colours = panel.mono ? monoPalettes : palettes;
  const painters = new Map<ThemeId, Painter>();
  const painterFor = (theme: ThemeId): Painter => {
    const p = painters.get(theme) ?? new Painter(ctx, colours[theme], panel.mono);
    painters.set(theme, p);
    return p;
  };
  // The first filled cell's theme covers the panel, and whatever no cell claims.
  const base = scene.cells.find((cell) => cell !== null)?.theme ?? "dark";
  const full = { x: 0, y: 0, w: panel.w, h: panel.h };
  ctx.save();
  reset(ctx);
  painterFor(base).rect(full, colours[base].bg);
  const area = contentBox(panel);
  const gap = gutterFor(area);
  const cells = cellBoxes(scene.layout, panel).map((box, i): Placed => ({ box, theme: scene.cells[i]?.theme ?? base }));
  if (cells.some((cell) => cell.theme !== base)) {
    for (const { box, theme } of cells) painterFor(theme).rect(ground(box, area, gap), colours[theme].bg);
  }
  dividers(cells, painterFor, gap, Math.min(area.w, area.h) >= 360 ? 2 : 1);
  const env: DrawEnv = { now, settings, data, panel, images };
  scene.cells.forEach((cell, i) => {
    const box = cells[i]?.box;
    if (!cell || !box) return;
    reset(ctx);
    drawCell(painterFor(cell.theme), box, cell.widget, env, registry);
  });
  // Antialiased greys would otherwise be rounded by the encoder: round them here so previews match.
  // Both mono themes reduce to the same black and white, so one pass covers mixed pictures.
  if (panel.mono) toOneBit(ctx, full, colours[base], false);
  ctx.restore();
}
