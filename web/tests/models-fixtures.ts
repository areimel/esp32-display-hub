// Shared fixtures for the model pipeline tests: STL bytes, a minimal model.yaml, temp roots, GLB readers.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { sha256 } from "../scripts/models/source.ts";

export const TRI = [0, 0, 0, 1, 0, 0, 0, 1, 0];
export function binaryStl(tris: number[][]): Uint8Array {
  const buf = new Uint8Array(84 + tris.length * 50);
  buf.set(new TextEncoder().encode("solid looks-ascii-but-binary"));
  const v = new DataView(buf.buffer);
  v.setUint32(80, tris.length, true);
  tris.forEach((t, i) => t.forEach((n, k) => v.setFloat32(84 + i * 50 + 12 + k * 4, n, true)));
  return buf;
}
export const HEX = "a".repeat(64);
export const SRC = `  - { path: a.stl, sha256: ${HEX}, licence: MIT, author: me, page: "https://x" }`;
export const model = (o: { sources?: string; extra?: string; parts?: string } = {}) =>
  `name: T\nsources:\n${o.sources ?? SRC}\nunits: 0.001\norient: { front: +x, up: +y }\nkeep: {}\nparts:\n` +
  `${o.parts ?? "  - { name: body, material: body, pick: largest }"}\nsmooth: 35\nscreen: { pixels: [10, 10] }\n${o.extra ?? ""}`;
export function sphere(cx: number, r: number, nu = 32, nv = 20): number[][] {
  const p = (i: number, j: number) => {
    const a = (i / nu) * Math.PI * 2, b = (j / nv) * Math.PI;
    return [cx + r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a)];
  };
  const out: number[][] = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    out.push([...p(i, j), ...p(i + 1, j), ...p(i, j + 1)], [...p(i + 1, j), ...p(i + 1, j + 1), ...p(i, j + 1)]);
  }
  return out;
}

/** Write models/t/{model.yaml,<files>} in a temp root and return the root. */
export function fixture(files: Record<string, Uint8Array>, yaml: (sha: Record<string, string>) => string): string {
  const root = mkdtempSync(join(tmpdir(), "model-test-"));
  mkdirSync(join(root, "models", "t"), { recursive: true });
  const sha: Record<string, string> = {};
  for (const [name, bytes] of Object.entries(files)) {
    writeFileSync(join(root, "models", "t", name), bytes);
    sha[name] = sha256(bytes);
  }
  writeFileSync(join(root, "models", "t", "model.yaml"), yaml(sha));
  return root;
}

export const entry = (name: string, sha: string, extra = "") => `  - { path: ${name}, sha256: ${sha}, licence: MIT, author: me, page: "https://x"${extra} }`;
export const RECT = "rects:\n  - { name: pad, material: pad, center: [0, 0, 0], width: 10, height: 6, radius: 1, facing: front, uv: true }";
export const read = async (glb: Uint8Array) => {
  await MeshoptDecoder.ready;
  return new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ "meshopt.decoder": MeshoptDecoder }).readBinary(glb);
};
export const prim = async (glb: Uint8Array, name: string) => (await read(glb)).getRoot().listNodes().find((n) => n.getName() === name)!.getMesh()!.listPrimitives()[0];
export const tris = async (glb: Uint8Array, name: string) => {
  const p = await prim(glb, name);
  return (p.getIndices()?.getCount() ?? p.getAttribute("POSITION")!.getCount()) / 3;
};
