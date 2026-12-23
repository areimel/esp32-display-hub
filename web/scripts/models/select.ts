// Choose which components to keep and name them by the config's rules. Pure.
import { describeComponent, type Component } from "./components.ts";
import type { ModelConfig, Part } from "./types.ts";

const AXES = ["x", "y", "z"] as const;
const LIST_CAP = 25;

export function keepComponents(all: Component[], keep: ModelConfig["keep"]): Component[] {
  return all.filter((c) =>
    AXES.every((a, i) => {
      const r = keep[a];
      return !r || (c.min[i] >= r[0] && c.max[i] <= r[1]);
    }),
  );
}

function distance(c: Component, near: Record<string, number | undefined>): number {
  return Math.hypot(...AXES.map((a, i) => (near[a] === undefined ? 0 : (c.min[i] + c.max[i]) / 2 - near[a]!)));
}

function merge(list: Component[]): Component {
  const min = [0, 1, 2].map((i) => Math.min(...list.map((c) => c.min[i]))) as Component["min"];
  const max = [0, 1, 2].map((i) => Math.max(...list.map((c) => c.max[i]))) as Component["max"];
  const soup = new Float32Array(list.reduce((n, c) => n + c.soup.length, 0));
  let at = 0;
  for (const c of list) { soup.set(c.soup, at); at += c.soup.length; }
  const files = new Set(list.map((c) => c.file));
  return { file: files.size === 1 ? list[0].file : "", index: -1, soup, triangles: list.reduce((n, c) => n + c.triangles, 0), min, max };
}

export interface NamedPart { part: Part; component: Component }

/** Match each part to one component (or, for `all`, to the merge of the rest); every kept
 * component must be used exactly once. */
export function assignParts(kept: Component[], parts: Part[]): NamedPart[] {
  const free = new Set(kept);
  const out: NamedPart[] = [];
  const rank = (p: Part) => (p.pick === "largest" ? 0 : p.pick === "all" ? 2 : 1);
  // "largest" first so a "near" rule cannot steal the body; "all" last, it takes what is left.
  for (const part of [...parts].sort((a, b) => rank(a) - rank(b))) {
    const list = [...free].filter((c) => !part.file || c.file === part.file);
    if (list.length === 0) throw new Error(`parts: "${part.name}" has no component left to pick${part.file ? ` in "${part.file}"` : ""}`);
    const near = typeof part.pick === "object" ? part.pick.near : {};
    const best = part.pick === "all" ? merge(list)
      : part.pick === "largest" ? list.reduce((a, b) => (b.triangles > a.triangles ? b : a))
      : list.reduce((a, b) => (distance(b, near) < distance(a, near) ? b : a));
    for (const c of part.pick === "all" ? list : [best]) free.delete(c);
    out.push({ part, component: best });
  }
  if (free.size > 0) {
    const rest = [...free].sort((a, b) => b.triangles - a.triangles);
    const lines = rest.slice(0, LIST_CAP).map((c) => `  ${describeComponent(c)}`);
    if (rest.length > LIST_CAP) lines.push(`  ... and ${rest.length - LIST_CAP} more`);
    throw new Error(`parts: ${free.size} kept component(s) are not named by any part; add parts, use "pick: all", or narrow "keep". Unclaimed (source coordinates):\n${lines.join("\n")}`);
  }
  return parts.map((p) => out.find((o) => o.part === p)!);
}
