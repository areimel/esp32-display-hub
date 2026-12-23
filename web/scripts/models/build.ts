// The build pipeline: model.yaml + mesh files -> GLB bytes and a report.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { splitComponents, type Vec3 } from "./components.ts";
import { parseModelConfig } from "./config.ts";
import { buildGlb, triangleCount, type OutMesh } from "./export.ts";
import { creasedMesh, disc, rect } from "./geometry.ts";
import { assignParts, keepComponents } from "./select.ts";
import { simplifySoup } from "./simplify.ts";
import { loadSources } from "./source.ts";
import { applyToSoup, makeTransform } from "./transform.ts";

export const WEB = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

export async function buildModel(id: string, root = WEB): Promise<{ glb: Uint8Array; report: string[] }> {
  const dir = join(root, "models", id);
  const cfg = parseModelConfig(readFileSync(join(dir, "model.yaml"), "utf8"));
  const loaded = await loadSources(cfg.sources, dir, join(root, "models", ".cache"));
  const all = loaded.flatMap((l) => splitComponents(l.soup, l.source.name));
  const kept = keepComponents(all, cfg.keep);
  const named = assignParts(kept, cfg.parts);
  // Centre on the bounding box of everything kept.
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const { component: c } of named) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c.min[i]); hi[i] = Math.max(hi[i], c.max[i]); }
  const centre = lo.map((v, i) => (v + hi[i]) / 2) as Vec3;
  const t = makeTransform(cfg.orient.front, cfg.orient.up, cfg.units, centre);

  const before: number[] = [];
  const meshes: OutMesh[] = [];
  for (const { part, component } of named) {
    let soup = applyToSoup(component.soup, t);
    before.push(soup.length / 9);
    if (cfg.simplify) soup = await simplifySoup(soup, cfg.simplify.ratio, cfg.simplify.error);
    meshes.push({ name: part.name, material: part.material, ...creasedMesh(soup, cfg.smooth) });
  }
  const partCount = meshes.length;
  // Generated shapes are exact: never simplified, always indexed with their UVs.
  for (const d of cfg.discs) {
    const c = t.point(d.center);
    meshes.push({ name: d.name, material: d.material, ...disc(c[0], c[1], c[2], d.radius * cfg.units, d.segments, d.facing, d.uv) });
  }
  for (const r of cfg.rects) {
    const c = t.point(r.center);
    meshes.push({ name: r.name, material: r.material, ...rect(c[0], c[1], c[2], r.width * cfg.units, r.height * cfg.units, r.radius * cfg.units, r.segments, r.facing, r.uv) });
  }
  const generated = meshes.slice(partCount).reduce((n, m) => n + triangleCount(m), 0);
  const glb = await buildGlb(meshes, cfg.compress);
  const kib = glb.length / 1024;
  if (cfg.maxKiB !== undefined && kib > cfg.maxKiB) {
    throw new Error(`${id}: GLB is ${kib.toFixed(1)} KiB, over maxKiB ${cfg.maxKiB}. Raise maxKiB, or lower simplify.ratio or raise simplify.error.`);
  }
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const after = sum(meshes.slice(0, partCount).map(triangleCount));
  const report = [`${id}: ${cfg.name}`, `  components in files: ${all.length}, kept: ${kept.length}, parts: ${partCount}`];
  named.forEach(({ part, component }, i) => report.push(`  ${part.name}: ${before[i]} triangles${cfg.simplify ? ` -> ${triangleCount(meshes[i])}` : ""}${component.index < 0 ? " (merged)" : ""}`));
  report.push(`  triangles: ${sum(before) + generated} before simplify, ${after + generated} after (${generated} generated)`);
  report.push(`  compress: ${cfg.compress ? "meshopt" : "off"}`);
  report.push(`  size: ${kib.toFixed(1)} KiB${cfg.maxKiB !== undefined ? ` (limit ${cfg.maxKiB})` : ""}`);
  return { glb, report };
}
