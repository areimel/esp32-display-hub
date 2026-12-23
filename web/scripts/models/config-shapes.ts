// The generated flat shapes of model.yaml: discs and rects, plus screen and simplify.
import type { Disc, ModelConfig, Rect } from "./types.ts";
import { bool, intIn, list, need, num, obj, opt, pos, posInt, str, vec3 } from "./validate.ts";

const facing = (v: unknown, p: string): "front" | "back" => {
  if (v !== "front" && v !== "back") throw new Error(`${p}: expected front or back`);
  return v;
};

export function disc(v: unknown, p: string): Disc {
  const o = obj(v, p, ["name", "material", "center", "radius", "facing", "uv", "segments"]);
  return {
    name: need(o, "name", p, str), material: need(o, "material", p, str), center: need(o, "center", p, vec3),
    radius: need(o, "radius", p, pos), facing: need(o, "facing", p, facing), uv: need(o, "uv", p, bool),
    segments: opt(o, "segments", p, intIn(8, 1000), 64),
  };
}

export function rect(v: unknown, p: string): Rect {
  const o = obj(v, p, ["name", "material", "center", "width", "height", "radius", "facing", "uv", "segments"]);
  const width = need(o, "width", p, pos), height = need(o, "height", p, pos);
  const radius = opt(o, "radius", p, num, 0);
  if (radius < 0 || radius > Math.min(width, height) / 2) throw new Error(`${p}.radius: expected 0 to half of the shorter side`);
  return {
    name: need(o, "name", p, str), material: need(o, "material", p, str), center: need(o, "center", p, vec3),
    width, height, radius, facing: need(o, "facing", p, facing), uv: need(o, "uv", p, bool),
    segments: opt(o, "segments", p, intIn(1, 64), 8),
  };
}

export const discs = (v: unknown, p: string) => list(v, p, disc);
export const rects = (v: unknown, p: string) => list(v, p, rect);

export function screen(v: unknown, p: string): ModelConfig["screen"] {
  const o = obj(v, p, ["pixels", "round", "mono"]);
  const pixels = need(o, "pixels", p, (x, q) => {
    if (!Array.isArray(x) || x.length !== 2) throw new Error(`${q}: expected [width, height]`);
    return [posInt(x[0], `${q}[0]`), posInt(x[1], `${q}[1]`)] as [number, number];
  });
  return { pixels, round: opt(o, "round", p, bool, false), mono: opt(o, "mono", p, bool, false) };
}

export function simplifyOptions(v: unknown, p: string): { ratio: number; error: number } {
  const o = obj(v, p, ["ratio", "error"]);
  const ratio = need(o, "ratio", p, num);
  if (ratio <= 0 || ratio > 1) throw new Error(`${p}.ratio: expected a number above 0 and up to 1`);
  return { ratio, error: need(o, "error", p, pos) };
}
