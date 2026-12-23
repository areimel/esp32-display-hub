/** Where a viewer's screen pixels come from: a canvas plus a per-frame update. */
export interface ScreenFeed {
  canvas: HTMLCanvasElement;
  /** Draws if needed; true when the pixels changed. */
  frame(nowMs: number): boolean;
  dispose?(): void;
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function makeCanvas([w, h]: [number, number], scale: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

/** A switched-off panel: dark, never changes after the first frame. */
export function offFeed(pixels: [number, number], scale: number): ScreenFeed {
  const [canvas, ctx] = makeCanvas(pixels, scale);
  ctx.fillStyle = "#050506";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let first = true;
  return { canvas, frame: () => (first ? !(first = false) : false) };
}

/**
 * A still image scaled to the panel with nearest-neighbour. Resolves after the
 * image has loaded; a failed load gives the off panel instead of an error.
 */
export async function imageFeed(url: string, pixels: [number, number], scale: number): Promise<ScreenFeed> {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    return offFeed(pixels, scale);
  }
  const [canvas, ctx] = makeCanvas(pixels, scale);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  let first = true;
  return { canvas, frame: () => (first ? !(first = false) : false) };
}

/**
 * A canvas the caller draws, e.g. the firmware's UI in JS. `draw` gets a
 * context already scaled so one unit is one panel pixel, and the time in ms;
 * it returns false when nothing changed (nothing or true counts as changed).
 * With reduced motion the time is frozen at 0, so animations show their first frame.
 */
export function canvasFeed(
  pixels: [number, number],
  scale: number,
  draw: (ctx: CanvasRenderingContext2D, nowMs: number) => boolean | void,
): ScreenFeed {
  const [canvas, ctx] = makeCanvas(pixels, scale);
  const frozen = reducedMotion();
  let first = true;
  return {
    canvas,
    frame(nowMs) {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const changed = draw(ctx, frozen ? 0 : nowMs) !== false;
      const result = changed || first;
      first = false;
      return result;
    },
  };
}
