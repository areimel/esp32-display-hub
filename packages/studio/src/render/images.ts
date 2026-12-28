import type { Scene } from "@display-hub/core";
import type { DrawEnv } from "./types.ts";

export type ImageCache = Map<string, DrawEnv["images"] extends ReadonlyMap<string, infer V> ? V : never>;

// Decoded by hand: fetch() on a data: URL is often blocked by a content security policy.
function blobFrom(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(",");
  const type = dataUrl.slice(5, dataUrl.indexOf(";"));
  const bytes = Uint8Array.from(atob(dataUrl.slice(comma + 1)), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type });
}

/** Decode a scene's pictures into `cache`, keyed by data URL. Broken ones are left out. */
export async function loadImages(scene: Scene, cache: ImageCache = new Map()): Promise<ImageCache> {
  const sources = scene.cells.flatMap((cell) => (cell?.widget.type === "image" && cell.widget.src ? [cell.widget.src] : []));
  await Promise.all(
    sources.filter((src) => !cache.has(src)).map(async (src) => {
      try {
        cache.set(src, await createImageBitmap(blobFrom(src)));
      } catch {
        // The widget shows its placeholder instead.
      }
    }),
  );
  return cache;
}
