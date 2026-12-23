// The `sources` list of model.yaml: one entry per mesh file.
import { basename, extname } from "node:path";
import type { Source } from "./types.ts";
import { list, need, obj, opt, str, vec3 } from "./validate.ts";

/** File name of a source's url or path, for the default name and the extension. */
export function sourceFileName(s: { url?: string; path?: string }): string {
  if (s.path) return basename(s.path);
  try {
    return basename(decodeURIComponent(new URL(s.url!).pathname));
  } catch {
    return basename(s.url!);
  }
}

function source(v: unknown, p: string): Source {
  const o = obj(v, p, ["name", "url", "path", "sha256", "licence", "author", "page", "offset", "rotate"]);
  if (("url" in o) === ("path" in o)) throw new Error(`${p}: give exactly one of url and path`);
  const sha256 = need(o, "sha256", p, str);
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error(`${p}.sha256: expected 64 lowercase hex digits`);
  const where = "url" in o ? { url: need(o, "url", p, str) } : { path: need(o, "path", p, str) };
  const file = sourceFileName(where);
  return {
    ...where, sha256,
    name: opt(o, "name", p, str, basename(file, extname(file))),
    licence: need(o, "licence", p, str), author: need(o, "author", p, str), page: need(o, "page", p, str),
    offset: opt(o, "offset", p, vec3, [0, 0, 0]), rotate: opt(o, "rotate", p, vec3, [0, 0, 0]),
  };
}

export function sources(v: unknown, p: string): Source[] {
  const out = list(v, p, source, true);
  const seen = new Set<string>();
  out.forEach((s, i) => {
    if (seen.has(s.name)) throw new Error(`${p}[${i}].name: duplicate source name "${s.name}"`);
    seen.add(s.name);
  });
  return out;
}
