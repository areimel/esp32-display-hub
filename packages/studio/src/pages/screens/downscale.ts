import { fitWithin, MAX_DATA_URL, MAX_EDGE } from "./imageSize.ts";

/** Reads a picture file and re-encodes it small enough to keep in a screen. */
export async function pictureToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("That file is not a picture this app can read.");
  });
  try {
    for (let edge = MAX_EDGE; edge >= 128; edge = Math.floor(edge * 0.75)) {
      const { w, h } = fitWithin(bitmap.width, bitmap.height, edge);
      const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, w, h);
      // WebP keeps transparency; a browser that cannot write it gives PNG instead.
      const url = canvas.toDataURL("image/webp", 0.85);
      if (url.length <= MAX_DATA_URL) return url;
    }
    throw new Error("That picture is too large to save.");
  } finally {
    bitmap.close();
  }
}
