import type { Palette, Ctx } from "./painter.ts";
import type { Box } from "./types.ts";

const luma = (r: number, g: number, b: number) => r * 0.299 + g * 0.587 + b * 0.114;
const rgb = (hex: string): number[] => {
  const h = hex.slice(1);
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
};

/**
 * Reduce an area to the two mono colours. `diffuse` spreads the error (Floyd-Steinberg) for photos;
 * without it pixels are thresholded, which keeps text and line edges crisp.
 */
export function toOneBit(ctx: Ctx, box: Box, palette: Palette, diffuse: boolean): void {
  const { x, y, w, h } = box;
  if (w <= 0 || h <= 0) return;
  const image = ctx.getImageData(x, y, w, h);
  const data = image.data;
  const gray = new Float32Array(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = luma(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!);
  const light = [255, 255, 255];
  const dark = [0, 0, 0];
  const [bg, ink] = [rgb(palette.bg), rgb(palette.ink)];
  const colors = luma(bg[0]!, bg[1]!, bg[2]!) > 127 ? { on: bg, off: ink } : { on: ink, off: bg };
  const add = (col: number, row: number, error: number) => {
    if (col >= 0 && col < w && row < h) gray[row * w + col]! += error;
  };
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const i = row * w + col;
      const white = gray[i]! > 127;
      const error = gray[i]! - (white ? light : dark)[0]!;
      if (diffuse) {
        add(col + 1, row, (error * 7) / 16);
        add(col - 1, row + 1, (error * 3) / 16);
        add(col, row + 1, (error * 5) / 16);
        add(col + 1, row + 1, error / 16);
      }
      const color = white ? colors.on : colors.off;
      data.set([color[0]!, color[1]!, color[2]!, 255], i * 4);
    }
  }
  ctx.putImageData(image, x, y);
}
