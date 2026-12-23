// --inspect: list the connected components of each mesh file, to write keep/parts/discs by.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { describeComponent, splitComponents } from "./components.ts";
import { parseModelConfig } from "./config.ts";
import { sourceFileName } from "./config-sources.ts";
import { parseMesh } from "./mesh.ts";
import { loadSources, sha256 } from "./source.ts";

const LINE_CAP = 40;

/** Describe one file's components, largest first. Indexes are file order, as in build errors. */
export function inspectSoup(name: string, soup: Float32Array): string[] {
  const comps = splitComponents(soup, "");
  const min = [0, 1, 2].map((i) => Math.min(...comps.map((c) => c.min[i])));
  const max = [0, 1, 2].map((i) => Math.max(...comps.map((c) => c.max[i])));
  const r = (v: number[]) => `[${v.map((n) => +n.toFixed(2)).join(", ")}]`;
  const lines = [`${name}: ${soup.length / 9} triangles, ${comps.length} components`, `  bounding box min ${r(min)} max ${r(max)}`];
  const sorted = [...comps].sort((a, b) => b.triangles - a.triangles);
  const room = Math.max(1, LINE_CAP - 2 - 1);
  for (const c of sorted.slice(0, sorted.length > room + 1 ? room : sorted.length)) lines.push(`  ${describeComponent(c)}`);
  if (sorted.length > room + 1) lines.push(`  ... and ${sorted.length - room} more smaller components`);
  return lines;
}

/** <id> of a model folder (coordinates are after each source's offset and rotate, as the yaml sees them),
 * or a file path, or an http(s) URL (raw file coordinates, with the sha256 to paste into the yaml). */
export async function inspect(arg: string, root: string): Promise<string[]> {
  const dir = join(root, "models", arg);
  let yaml: string | undefined;
  try { yaml = readFileSync(join(dir, "model.yaml"), "utf8"); } catch { /* not a model id */ }
  if (yaml !== undefined) {
    const cfg = parseModelConfig(yaml);
    const loaded = await loadSources(cfg.sources, dir, join(root, "models", ".cache"));
    return loaded.flatMap((l) => inspectSoup(`${l.source.name} (${sourceFileName(l.source)}, after offset/rotate)`, l.soup));
  }
  const isUrl = /^https?:\/\//.test(arg);
  let bytes: Uint8Array, file: string;
  if (isUrl) {
    const res = await fetch(arg);
    if (!res.ok) throw new Error(`download failed (${res.status}) from ${arg}`);
    bytes = new Uint8Array(await res.arrayBuffer());
    file = sourceFileName({ url: arg });
    // Keep a copy so a later build of the same URL does not download again.
    const cache = join(root, "models", ".cache");
    mkdirSync(cache, { recursive: true });
    writeFileSync(join(cache, `${sha256(bytes)}${file.slice(file.lastIndexOf(".")).toLowerCase()}`), bytes);
  } else {
    file = resolve(arg);
    try { bytes = readFileSync(file); } catch { throw new Error(`"${arg}" is neither a model id (models/<id>/model.yaml), a file nor a URL`); }
  }
  return [`sha256 ${sha256(bytes)}`, ...inspectSoup(basename(file), parseMesh(bytes, file))];
}
