// Load the mesh files of a model: download URLs into a gitignored cache, read local
// paths, check every sha256, parse, then place each file with its offset and rotate.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { sourceFileName } from "./config-sources.ts";
import { parseMesh } from "./mesh.ts";
import type { Source } from "./types.ts";
import { placeSoup } from "./transform.ts";

export const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

export interface LoadedSource { source: Source; soup: Float32Array }

/** Bytes of a source, sha256-checked. Downloads are cached by hash as <cache>/<sha256><ext>. */
export async function loadBytes(s: Pick<Source, "url" | "path" | "sha256" | "name">, modelDir: string, cacheDir: string): Promise<Uint8Array> {
  if (s.path) {
    const file = resolve(modelDir, s.path);
    if (!existsSync(file)) throw new Error(`source "${s.name}": file not found: ${file}`);
    const bytes = readFileSync(file);
    const got = sha256(bytes);
    if (got !== s.sha256) throw new Error(`source "${s.name}": sha256 of ${file} is ${got}, config expects ${s.sha256}. Update model.yaml.`);
    return bytes;
  }
  const cached = join(cacheDir, `${s.sha256}${extname(sourceFileName(s)).toLowerCase()}`);
  if (existsSync(cached)) return readFileSync(cached);
  const res = await fetch(s.url!);
  if (!res.ok) throw new Error(`source "${s.name}": download failed (${res.status}) from ${s.url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const got = sha256(bytes);
  if (got !== s.sha256) throw new Error(`source "${s.name}": sha256 of ${s.url} is ${got}, config expects ${s.sha256}. Update model.yaml.`);
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(`${cached}.part`, bytes);
  renameSync(`${cached}.part`, cached);
  return bytes;
}

export async function loadSources(sources: Source[], modelDir: string, cacheDir: string): Promise<LoadedSource[]> {
  const out: LoadedSource[] = [];
  for (const source of sources) {
    const bytes = await loadBytes(source, modelDir, cacheDir);
    const soup = parseMesh(bytes, sourceFileName(source));
    out.push({ source, soup: placeSoup(soup, source.rotate, source.offset) });
  }
  return out;
}
