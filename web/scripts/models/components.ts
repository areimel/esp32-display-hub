// Weld vertices and split a triangle soup into connected components. Pure.
import type { Soup } from "./stl.ts";

export type Vec3 = [number, number, number];

export interface Component {
  /** Name of the source the component came from ("" when not tracked). */
  file: string;
  /** Position in the component list of its file (file order, not size order). */
  index: number;
  /** Triangle soup of this component only (9 floats per triangle). */
  soup: Soup;
  triangles: number;
  min: Vec3;
  max: Vec3;
}

/** Vertices closer than this (file units) are the same vertex. */
const WELD = 1e-4;

function find(parent: Int32Array, i: number): number {
  while (parent[i] !== i) {
    parent[i] = parent[parent[i]];
    i = parent[i];
  }
  return i;
}

/** Components come back in the order of their first triangle in the file. */
export function splitComponents(soup: Soup, file = ""): Component[] {
  const tris = soup.length / 9;
  const ids = new Map<string, number>();
  const vert = new Int32Array(tris * 3);
  for (let i = 0; i < tris * 3; i++) {
    const key = [0, 1, 2].map((k) => Math.round(soup[i * 3 + k] / WELD)).join(",");
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = ids.size));
    vert[i] = id;
  }
  const parent = Int32Array.from({ length: ids.size }, (_, i) => i);
  for (let t = 0; t < tris; t++) {
    const a = find(parent, vert[t * 3]);
    for (let k = 1; k < 3; k++) parent[find(parent, vert[t * 3 + k])] = a;
  }
  const groups = new Map<number, number[]>();
  for (let t = 0; t < tris; t++) {
    const root = find(parent, vert[t * 3]);
    (groups.get(root) ?? groups.set(root, []).get(root)!).push(t);
  }
  return [...groups.values()].map((list, index) => {
    const out = new Float32Array(list.length * 9);
    const min: Vec3 = [Infinity, Infinity, Infinity];
    const max: Vec3 = [-Infinity, -Infinity, -Infinity];
    list.forEach((t, n) => {
      for (let i = 0; i < 9; i++) {
        const v = soup[t * 9 + i];
        out[n * 9 + i] = v;
        min[i % 3] = Math.min(min[i % 3], v);
        max[i % 3] = Math.max(max[i % 3], v);
      }
    });
    return { file, index, soup: out, triangles: list.length, min, max };
  });
}

const fmt = (v: Vec3) => `[${v.map((n) => +n.toFixed(2)).join(", ")}]`;

/** One line for humans and the yaml: where it is, how big, how many triangles (source coordinates). */
export function describeComponent(c: Component): string {
  const centre = c.min.map((v, i) => (v + c.max[i]) / 2) as Vec3;
  return `${c.file ? `${c.file} ` : ""}#${c.index}: ${c.triangles} triangles, min ${fmt(c.min)} max ${fmt(c.max)} centre ${fmt(centre)}`;
}
