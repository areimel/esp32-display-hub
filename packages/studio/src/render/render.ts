import type { Panel, Screen, Settings, Widget, WidgetData } from "@display-hub/core";
import { toOneBit } from "./dither.ts";
import { message } from "./kit.ts";
import { cellBoxes, contentBox, gutterFor } from "./layout.ts";
import { monoPalettes, Painter, palettes, padFor, type Ctx } from "./painter.ts";
import type { Box, DrawEnv, DrawWidget, WidgetRegistry } from "./types.ts";
import { widgets } from "./widgets/index.ts";

export interface RenderInput {
  screen: Screen;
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

/** Hairlines in the gutters between neighbouring cells; pieces of one gutter join into one line. */
function dividers(p: Painter, boxes: Box[], gap: number, thickness: number): void {
  const lines = new Map<string, { vertical: boolean; at: number; from: number; to: number; inset: number }>();
  const mid = Math.floor((gap - thickness) / 2);
  const add = (vertical: boolean, at: number, from: number, to: number, inset: number) => {
    if (to <= from) return;
    const key = `${vertical}:${at}`;
    const line = lines.get(key);
    if (!line) lines.set(key, { vertical, at, from, to, inset });
    else Object.assign(line, { from: Math.min(line.from, from), to: Math.max(line.to, to) });
  };
  for (const a of boxes) {
    for (const b of boxes) {
      if (b.x === a.x + a.w + gap) add(true, a.x + a.w + mid, Math.max(a.y, b.y), Math.min(a.y + a.h, b.y + b.h), padFor(a));
      if (b.y === a.y + a.h + gap) add(false, a.y + a.h + mid, Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w), padFor(a));
    }
  }
  for (const { vertical, at, from, to, inset } of lines.values()) {
    const [start, length] = [from + inset, to - from - inset * 2];
    p.rect(vertical ? { x: at, y: start, w: thickness, h: length } : { x: start, y: at, w: length, h: thickness });
  }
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

/** Draw a screen at one canvas pixel per device pixel. The canvas must be `panel.w` by `panel.h`. */
export function renderScreen(ctx: Ctx, input: RenderInput, registry: WidgetRegistry = widgets): void {
  const { screen, panel, settings, data, now, images = new Map() } = input;
  const palette = (panel.mono ? monoPalettes : palettes)[screen.theme];
  const p = new Painter(ctx, palette, panel.mono);
  const full = { x: 0, y: 0, w: panel.w, h: panel.h };
  ctx.save();
  reset(ctx);
  p.rect(full, palette.bg);
  const boxes = cellBoxes(screen.layout, panel);
  const area = contentBox(panel);
  dividers(p, boxes, gutterFor(area), Math.min(area.w, area.h) >= 360 ? 2 : 1);
  const env: DrawEnv = { now, settings, data, panel, images };
  screen.cells.forEach((widget, i) => {
    const box = boxes[i];
    if (!widget || !box) return;
    reset(ctx);
    drawCell(p, box, widget, env, registry);
  });
  // Antialiased greys would otherwise be rounded by the encoder: round them here so previews match.
  if (panel.mono) toOneBit(ctx, full, palette, false);
  ctx.restore();
}
