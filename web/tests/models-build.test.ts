import { test } from "node:test";
import assert from "node:assert/strict";
import { buildModel } from "../scripts/models/build.ts";
import { sha256 } from "../scripts/models/source.ts";
import { HEX, RECT, binaryStl, entry, fixture, model, prim, read, sphere, tris } from "./models-fixtures.ts";

test("a build assembles two local files with offset and checks sha256", async () => {
  const files = { "a.stl": binaryStl(sphere(0, 10, 8, 6)), "b.stl": binaryStl(sphere(0, 4, 8, 6)) };
  const yaml = (s: Record<string, string>) => model({
    sources: `${entry("a.stl", s["a.stl"])}\n${entry("b.stl", s["b.stl"], ", offset: [30, 0, 0]")}`,
    parts: "  - { name: body, material: body, pick: largest, file: a }\n  - { name: knob, material: knob, pick: all, file: b }",
    extra: RECT,
  });
  const { glb, report } = await buildModel("t", fixture(files, yaml));
  assert.deepEqual((await read(glb)).getRoot().listNodes().map((n) => n.getName()), ["body", "knob", "pad"]);
  assert.ok(report.some((l) => /triangles: \d+ before simplify, \d+ after/.test(l)));
  const bad = fixture(files, (s) => yaml(s).replace(s["b.stl"], HEX));
  await assert.rejects(buildModel("t", bad), /source "b": sha256 of .* is [0-9a-f]{64}, config expects a+/);
  const missing = fixture({ "a.stl": files["a.stl"] }, (s) => model({ sources: entry("nope.stl", s["a.stl"]) }));
  await assert.rejects(buildModel("t", missing), /source "nope": file not found/);
});

test("simplify reduces part triangles, keeps normals, and leaves rects intact", async () => {
  const files = { "a.stl": binaryStl(sphere(0, 10)) };
  const yaml = (extra: string) => (s: Record<string, string>) => model({ sources: entry("a.stl", s["a.stl"]), extra: `${RECT}\n${extra}` });
  const plain = (await buildModel("t", fixture(files, yaml("")))).glb;
  const slim = (await buildModel("t", fixture(files, yaml("simplify: { ratio: 0.25, error: 0.1 }")))).glb;
  const [slimBody, plainBody] = [await tris(slim, "body"), await tris(plain, "body")];
  assert.ok(slimBody < plainBody / 2, `${slimBody} vs ${plainBody}`);
  assert.ok(slim.length < plain.length);
  for (const n of ["body", "pad"]) assert.ok((await prim(slim, n)).getAttribute("NORMAL"), `${n} has normals`);
  assert.equal(await tris(slim, "pad"), await tris(plain, "pad"));
  const pad = await prim(slim, "pad");
  assert.ok(pad.getAttribute("TEXCOORD_0"));
  assert.equal(pad.getAttribute("POSITION")!.getCount(), 1 + 4 * 9);
});

test("maxKiB fails the build when the GLB is larger", async () => {
  const build = (limit: number) => buildModel("t", fixture({ "a.stl": binaryStl(sphere(0, 10)) }, (s) => model({ sources: entry("a.stl", s["a.stl"]), extra: `maxKiB: ${limit}` })));
  await assert.rejects(build(1), /GLB is [\d.]+ KiB, over maxKiB 1/);
  await build(500);
});

test("builds are deterministic", async () => {
  const root = fixture({ "a.stl": binaryStl(sphere(0, 10)) }, (s) => model({ sources: entry("a.stl", s["a.stl"]), extra: `simplify: { ratio: 0.5, error: 0.05 }\n${RECT}` }));
  const [x, y] = [await buildModel("t", root), await buildModel("t", root)];
  assert.equal(sha256(x.glb), sha256(y.glb));
});

const SPHERE = { "a.stl": binaryStl(sphere(0, 10)) };
const withExtra = (extra: string) => fixture(SPHERE, (s) => model({ sources: entry("a.stl", s["a.stl"]), extra: `${RECT}\n${extra}` }));

test("compress shrinks the GLB, keeps names, normals and rect UVs, and is deterministic", async () => {
  const on = (await buildModel("t", withExtra("compress: true"))).glb;
  const off = (await buildModel("t", withExtra("compress: false"))).glb;
  assert.ok(on.length < off.length, `${on.length} vs ${off.length}`);
  assert.ok(new TextDecoder().decode(on.slice(0, 2048)).includes("EXT_meshopt_compression"));
  assert.ok(!new TextDecoder().decode(off.slice(0, 2048)).includes("EXT_meshopt_compression"));
  for (const glb of [on, off]) {
    const root = (await read(glb)).getRoot();
    assert.deepEqual(root.listNodes().map((n) => n.getName()), ["body", "pad"]);
    assert.deepEqual(root.listMaterials().map((m) => m.getName()), ["body", "pad"]);
    assert.ok((await prim(glb, "body")).getAttribute("NORMAL"));
    // The generated pad keeps its UV corners (0 and 1) to well under a pixel of an 800 px texture.
    const uv = (await prim(glb, "pad")).getAttribute("TEXCOORD_0")!;
    const vals = Array.from({ length: uv.getCount() * 2 }, (_, i) => uv.getElement(Math.floor(i / 2), [0, 0])[i % 2]);
    assert.ok(Math.min(...vals) < 1e-3 && Math.max(...vals) > 1 - 1e-3);
    const eps = 0.5 / 800;
    assert.ok(vals.some((v) => Math.abs(v - 1) < eps) && vals.some((v) => Math.abs(v) < eps));
  }
  const again = (await buildModel("t", withExtra("compress: true"))).glb;
  assert.equal(sha256(on), sha256(again));
});
