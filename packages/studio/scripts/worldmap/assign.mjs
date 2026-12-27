// Gives every piece its offset, folds slivers into their neighbours and merges equal pieces.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { CHECKS, MULTI, corrected, countryOffset, standardOffset } from "./offsets.mjs";
import { mapshaper } from "./source.mjs";

const SLIVER = 5; // square degrees, at the equator
const OWN_ID = { KOS: "XK" }; // other places without an ISO code keep their three-letter id

const rings = (geometry) => (geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat());

function area(geometry) {
  const ring = rings(geometry)[0];
  let sum = 0;
  for (let i = 1; i < ring.length; i++) sum += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
  return Math.abs(sum / 2) * Math.cos((ring[0][1] * Math.PI) / 180);
}

const vertices = (piece) => new Set(rings(piece.geometry).flat().map(String));
const shared = (a, b) => [...a].filter((v) => b.has(v)).length;

/** Slivers take the offset of the neighbour they touch most, largest pieces first. */
function foldSlivers(list) {
  const settled = list.filter((p) => p.offset !== null && p.area >= SLIVER).map((p) => ({ p, v: vertices(p) }));
  for (const piece of list) {
    if (piece.offset !== null && piece.area >= SLIVER) continue;
    const mine = vertices(piece);
    let best;
    let most = 0;
    for (const other of settled) {
      const n = shared(mine, other.v);
      if (n > most) [best, most] = [other.p, n];
    }
    if (best) piece.offset = best.offset;
    else if (piece.offset === null) piece.offset = settled[0]?.p.offset ?? countryOffset(piece.id);
  }
}

export function assign(dir, union) {
  const byCountry = new Map();
  for (const { geometry, properties: p } of union) {
    if (!geometry) continue;
    const id = p.ISO_A2_EH !== "-99" ? p.ISO_A2_EH : (OWN_ID[p.ADM0_A3] ?? p.ADM0_A3);
    // Drop the tip of Siberia that wraps round to the far left.
    if (id === "RU" && rings(geometry)[0].every(([lon]) => lon < -165)) continue;
    let offset = null;
    if (!MULTI.has(id)) offset = countryOffset(id);
    else if (p.fixFor === id) offset = p.fix;
    else if (p.zone !== null && p.zone !== undefined) offset = corrected(id, p.zone);
    if (!byCountry.has(id)) byCountry.set(id, []);
    byCountry.get(id).push({ id, geometry, offset, area: area(geometry) });
  }
  const features = [];
  for (const [id, list] of byCountry) {
    if (MULTI.has(id)) foldSlivers(list.sort((a, b) => b.area - a.area));
    for (const p of list) features.push({ type: "Feature", properties: { id, offset: p.offset }, geometry: p.geometry });
  }
  writeFileSync(join(dir, "assigned.geojson"), JSON.stringify({ type: "FeatureCollection", features }));
  return mapshaper(dir, ["-i", "assigned.geojson", "-dissolve", "id,offset"], "merged.geojson");
}

const inRing = ([x, y], ring) =>
  ring.reduce((inside, [bx, by], i) => {
    const [ax, ay] = ring[(i || ring.length) - 1];
    return by > y !== ay > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx ? !inside : inside;
  }, false);

/** Returns a line for each city whose piece does not show its offset. */
export function mismatches(features) {
  const wrong = [];
  for (const [id, cities] of Object.entries(CHECKS)) {
    for (const city of cities) {
      const [zone, lon, lat] = city.split(" ");
      const found = features
        .filter((f) => f.properties.id === id && rings(f.geometry).filter((r) => inRing([+lon, +lat], r)).length % 2)
        .map((f) => f.properties.offset);
      const want = standardOffset(zone);
      if (!found.includes(want)) wrong.push(`${zone}: want ${want}, map shows ${found.join(",") || "no land"}`);
    }
  }
  return wrong;
}
