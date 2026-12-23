// The one place a mesh file becomes a triangle soup. To support another format,
// add its extension and parser here; everything downstream only sees a soup.
import { extname } from "node:path";
import { parseStl, type Soup } from "./stl.ts";

const LOADERS: Record<string, (bytes: Uint8Array) => Soup> = {
  ".stl": parseStl,
};

export const SUPPORTED_EXTENSIONS = Object.keys(LOADERS);

export function parseMesh(bytes: Uint8Array, filename: string): Soup {
  const ext = extname(filename).toLowerCase();
  const load = LOADERS[ext];
  if (!load) {
    throw new Error(`${filename}: unsupported mesh format "${ext || "(no extension)"}"; supported: ${SUPPORTED_EXTENSIONS.join(" ")}. Export STEP, OBJ or 3MF to STL first.`);
  }
  return load(bytes);
}
