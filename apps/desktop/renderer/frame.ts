// The hidden drawing page: turns render jobs into the exact pixels of a panel.
import type { RenderJob } from "@display-hub/core";
import { loadImages, loadRenderFonts, renderScreen, type ImageCache } from "@display-hub/studio/render";
import "@display-hub/studio/styles.css"; // the font faces

const images: ImageCache = new Map();
const IMAGE_LIMIT = 40;

// Canvas draws with a fallback font instead of waiting, so every face (all subsets) is loaded first.
const fonts = loadRenderFonts().then(() => Promise.all([...document.fonts].map((face) => face.load())));

async function draw({ screen, panel, settings, data, now }: RenderJob): Promise<Uint8ClampedArray> {
  await fonts;
  if (images.size > IMAGE_LIMIT) images.clear();
  await loadImages(screen, images);
  // An offscreen canvas is panel pixels exactly, whatever the computer's display scale is.
  const context = new OffscreenCanvas(panel.w, panel.h).getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No canvas to draw on");
  renderScreen(context, { screen, panel, settings, data, now, images });
  return context.getImageData(0, 0, panel.w, panel.h).data;
}

window.frameHost.onJob((id, job) => {
  draw(job as RenderJob).then(
    (rgba) => window.frameHost.done({ id, rgba }),
    (error: unknown) => window.frameHost.done({ id, error: error instanceof Error ? error.message : String(error) }),
  );
});
window.frameHost.ready();
