// Downloads the Natural Earth shapes and runs mapshaper on them.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { REGION_FIXES } from "./offsets.mjs";

export const NATURAL_EARTH = "v5.1.2";
export const MAPSHAPER = "mapshaper@0.8.36";
export const SOUTH = -56;
export const NORTH = 80;
const BASE = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NATURAL_EARTH}/geojson`;

async function download(name, dir) {
  const response = await fetch(`${BASE}/${name}`);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  writeFileSync(join(dir, name), Buffer.from(await response.arrayBuffer()));
}

export function mapshaper(dir, args, output) {
  execFileSync("pnpm", ["dlx", MAPSHAPER, ...args, "-o", output, "format=geojson"], { cwd: dir, stdio: ["ignore", "ignore", "inherit"] });
  return JSON.parse(readFileSync(join(dir, output), "utf8")).features;
}

const box = ([country, w, s, e, n, fix]) => ({
  type: "Feature",
  properties: { fixFor: country, fix },
  geometry: { type: "Polygon", coordinates: [[[w, s], [w, n], [e, n], [e, s], [w, s]]] },
});

/** Countries cut by time zones and by the region fixes: pieces with { ADM0_A3, ISO_A2_EH, zone, fix, fixFor }. */
export async function pieces(dir) {
  const countries = "ne_110m_admin_0_countries.geojson";
  const zones = "ne_10m_time_zones.geojson";
  await Promise.all([download(countries, dir), download(zones, dir)]);
  writeFileSync(join(dir, "fix.geojson"), JSON.stringify({ type: "FeatureCollection", features: REGION_FIXES.map(box) }));
  return mapshaper(dir, [
    "-i", countries, zones, "fix.geojson", "combine-files",
    "-rename-layers", "c,z,f",
    "-filter", "target=c", 'ADM0_A3 !== "ATA"',
    "-filter-fields", "target=c", "ADM0_A3,ISO_A2_EH",
    "-filter-fields", "target=z", "zone",
    "-dissolve", "target=z", "zone",
    "-simplify", "target=z", "dp", "interval=20000", "keep-shapes",
    "-union", "target=c,z,f", "name=u",
    "-filter", "target=u", "!!ADM0_A3",
    "-clip", "target=u", `bbox=-180,${SOUTH},180,${NORTH}`,
    "-explode", "target=u",
  ], "union.geojson");
}
