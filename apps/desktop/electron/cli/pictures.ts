import type { Panel } from "@display-hub/core";
import { fitWithin, MAX_DATA_URL, MAX_EDGE } from "@display-hub/studio/pictures";
import { nativeImage } from "electron";

/** The drawn frame as a PNG in base64. Frames are opaque, so only the channel order changes. */
export function toPngBase64(rgba: Uint8ClampedArray, { w, h }: Panel): string {
  const bgra = Buffer.from(rgba);
  for (let i = 0; i < bgra.length; i += 4) [bgra[i], bgra[i + 2]] = [bgra[i + 2]!, bgra[i]!];
  return nativeImage.createFromBitmap(bgra, { width: w, height: h }).toPNG().toString("base64");
}

const isWebp = (file: Buffer): boolean => file.toString("latin1", 0, 4) === "RIFF" && file.toString("latin1", 8, 12) === "WEBP";
const isPng = (file: Buffer): boolean => file.readUInt32BE(0) === 0x89504e47;
const dataUrl = (type: string, data: Buffer): string => `data:image/${type};base64,${data.toString("base64")}`;

/** The same limits as the studio's picture chooser, for a file sent by the command line. */
export function pictureFromFile(base64: string): string {
  const file = Buffer.from(base64, "base64");
  if (file.length < 12) throw new Error("That file is not a picture this app can read.");
  if (isWebp(file)) {
    // Electron cannot decode WebP here, but a small enough one needs no change.
    const url = dataUrl("webp", file);
    if (url.length > MAX_DATA_URL) throw new Error("That WebP picture is too large. Use a smaller one, or a PNG or JPEG.");
    return url;
  }
  const image = nativeImage.createFromBuffer(file);
  if (image.isEmpty()) throw new Error("That file is not a picture this app can read. Use PNG, JPEG or WebP.");
  const size = image.getSize();
  for (let edge = MAX_EDGE; edge >= 128; edge = Math.floor(edge * 0.75)) {
    const { w, h } = fitWithin(size.width, size.height, edge);
    const small = image.resize({ width: w, height: h, quality: "best" });
    const url = isPng(file) ? dataUrl("png", small.toPNG()) : dataUrl("jpeg", small.toJPEG(85));
    if (url.length <= MAX_DATA_URL) return url;
  }
  throw new Error("That picture is too large to save.");
}
