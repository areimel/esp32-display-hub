// Read and validate models/<id>/model.yaml. Unknown keys are errors with the key path.
import { parse } from "yaml";
import { discs, rects, screen, simplifyOptions } from "./config-shapes.ts";
import { sources } from "./config-sources.ts";
import type { Axis, ModelConfig, Part, Pick, Range } from "./types.ts";
import { bool, list, need, num, obj, opt, pos, str } from "./validate.ts";

export type * from "./types.ts";

const AXES = ["+x", "-x", "+y", "-y", "+z", "-z"];
const axis = (v: unknown, p: string): Axis => {
  if (typeof v !== "string" || !AXES.includes(v)) throw new Error(`${p}: expected one of ${AXES.join(" ")}`);
  return v as Axis;
};
const range = (v: unknown, p: string): Range => {
  if (!Array.isArray(v) || v.length !== 2) throw new Error(`${p}: expected [min, max]`);
  const r = v.map((n, i) => num(n, `${p}[${i}]`)) as Range;
  if (r[0] >= r[1]) throw new Error(`${p}: min must be below max`);
  return r;
};

function pick(v: unknown, p: string): Pick {
  if (v === "largest" || v === "all") return v;
  const o = obj(v, p, ["near"]);
  const near = obj(o.near, `${p}.near`, ["x", "y", "z"]);
  if (Object.keys(near).length === 0) throw new Error(`${p}.near: give at least one of x, y, z`);
  const out: Partial<Record<"x" | "y" | "z", number>> = {};
  for (const k of ["x", "y", "z"] as const) if (k in near) out[k] = num(near[k], `${p}.near.${k}`);
  return { near: out };
}

function part(v: unknown, q: string): Part {
  const e = obj(v, q, ["name", "material", "pick", "file"]);
  const file = opt<string | undefined>(e, "file", q, str, undefined);
  return { name: need(e, "name", q, str), material: need(e, "material", q, str), pick: need(e, "pick", q, pick), ...(file ? { file } : {}) };
}

export function parseModelConfig(text: string): ModelConfig {
  const keys = ["name", "sources", "units", "orient", "keep", "parts", "discs", "rects", "smooth", "simplify", "maxKiB", "compress", "screen"];
  const o = obj(parse(text), "model", keys);
  const src = need(o, "sources", "model", sources);
  const orient = need(o, "orient", "model", (v, p) => {
    const a = obj(v, p, ["front", "up"]);
    const r = { front: need(a, "front", p, axis), up: need(a, "up", p, axis) };
    if (r.front[1] === r.up[1]) throw new Error(`${p}: front and up must use different axes`);
    return r;
  });
  const keep = need(o, "keep", "model", (v, p) => {
    const k = obj(v, p, ["x", "y", "z"]);
    const out: ModelConfig["keep"] = {};
    for (const a of ["x", "y", "z"] as const) if (a in k) out[a] = range(k[a], `${p}.${a}`);
    return out;
  });
  const parts = need(o, "parts", "model", (v, p) => list(v, p, part, true));
  parts.forEach((x, i) => {
    if (x.file && !src.some((s) => s.name === x.file)) throw new Error(`model.parts[${i}].file: unknown source "${x.file}"`);
  });
  const d = opt(o, "discs", "model", discs, []);
  const r = opt(o, "rects", "model", rects, []);
  const seen = new Set<string>();
  for (const n of [...parts.map((x) => x.name), ...d.map((x) => x.name), ...r.map((x) => x.name)]) {
    if (seen.has(n)) throw new Error(`model: duplicate node name "${n}"`);
    seen.add(n);
  }
  const smooth = need(o, "smooth", "model", num);
  if (smooth < 0 || smooth > 180) throw new Error("model.smooth: expected degrees from 0 to 180");
  return {
    name: need(o, "name", "model", str), sources: src, units: need(o, "units", "model", pos), orient, keep, parts,
    discs: d, rects: r, smooth, screen: need(o, "screen", "model", screen),
    compress: opt(o, "compress", "model", bool, true),
    ...("simplify" in o ? { simplify: need(o, "simplify", "model", simplifyOptions) } : {}),
    ...("maxKiB" in o ? { maxKiB: need(o, "maxKiB", "model", pos) } : {}),
  };
}
