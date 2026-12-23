import type { Painter } from "../painter.ts";
import { toOneBit } from "../dither.ts";
import { clamp, content, lineRow, stack, type Row } from "../kit.ts";
import type { Box, DrawWidget } from "../types.ts";

/** A framed mountain-and-sun, so an empty image cell still looks intended. */
function placeholder(p: Painter, box: Box, caption: string): void {
  const inner = content(box);
  const { ctx } = p;
  const line = Math.max(1, Math.round(Math.min(inner.w, inner.h) / 120));
  ctx.strokeStyle = p.palette.line;
  ctx.lineWidth = line;
  ctx.setLineDash([line * 5, line * 4]);
  ctx.strokeRect(inner.x + line / 2, inner.y + line / 2, inner.w - line, inner.h - line);
  ctx.setLineDash([]);
  const side = Math.min(inner.w, inner.h) * 0.4;
  const cap = inner.h >= 70 ? clamp(side * 0.2, 8, 22) : 0;
  const art: Row = {
    h: side * 0.7,
    draw: (y) => {
      const x = inner.x + inner.w / 2 - side / 2;
      ctx.beginPath();
      for (const [dx, dy] of [[0, 0.7], [0.34, 0.18], [0.52, 0.45], [0.66, 0.3], [1, 0.7]] as const) ctx.lineTo(x + dx * side, y + dy * side);
      ctx.fillStyle = p.mono ? p.palette.ink : p.palette.dim;
      ctx.fill();
      p.circle(x + side * 0.74, y + side * 0.1, side * 0.1, { fill: p.palette.accent });
    },
  };
  const rows = [art];
  if (cap) rows.push(lineRow(p, inner, [caption], cap, { weight: 600, color: p.palette.dim }));
  stack(inner, rows, cap * 0.8);
}

export const drawImage: DrawWidget<"image"> = (p, box, widget, env) => {
  const image = env.images.get(widget.src);
  if (!image || !image.width || !image.height) return placeholder(p, box, widget.src ? "IMAGE LOADING" : "NO IMAGE");
  const area = widget.fit === "contain" ? content(box) : box;
  const pick = widget.fit === "cover" ? Math.max : Math.min;
  const scale = pick(area.w / image.width, area.h / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  const { ctx } = p;
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.w, area.h);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, area.x + (area.w - w) / 2, area.y + (area.h - h) / 2, w, h);
  ctx.restore();
  if (p.mono) toOneBit(ctx, box, p.palette, true);
};
