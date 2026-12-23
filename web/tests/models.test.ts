import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { parseMesh } from "../scripts/models/mesh.ts";
import { splitComponents } from "../scripts/models/components.ts";
import { parseModelConfig } from "../scripts/models/config.ts";
import { assignParts, keepComponents } from "../scripts/models/select.ts";
import { isBinaryStl, parseStl } from "../scripts/models/stl.ts";
import { disc, rect } from "../scripts/models/geometry.ts";
import { makeTransform, placeSoup } from "../scripts/models/transform.ts";
import { HEX, SRC, TRI, binaryStl, model } from "./models-fixtures.ts";

test("binary STL parses even when the header starts with solid", () => {
  const buf = binaryStl([TRI, TRI.map((n) => n + 5)]);
  assert.ok(isBinaryStl(buf));
  const soup = parseStl(buf);
  assert.equal(soup.length, 18);
  assert.deepEqual([...soup.slice(0, 9)], TRI);
});

test("ASCII STL parses", () => {
  const text = "solid t\nfacet normal 0 0 1\n outer loop\n  vertex 0 0 0\n  vertex 1 0 0\n  vertex 0 1 0\n endloop\nendfacet\nendsolid t\n";
  assert.deepEqual([...parseStl(new TextEncoder().encode(text))], TRI);
  assert.throws(() => parseStl(new TextEncoder().encode("solid empty\nendsolid")), /no complete triangles/);
});

test("components split by shared vertices and report their boxes", () => {
  const far = TRI.map((n) => n + 10);
  const touching = [1, 0, 0, 2, 0, 0, 1, 1, 0]; // shares the vertex (1,0,0) with TRI
  const comps = splitComponents(Float32Array.from([...TRI, ...touching, ...far]));
  assert.deepEqual(comps.map((c) => c.triangles).sort(), [1, 2]);
  const big = comps.find((c) => c.triangles === 2)!;
  assert.deepEqual(big.max, [2, 1, 0]);
});

test("keep filters by box and parts pick by rule", () => {
  const comps = splitComponents(Float32Array.from([...TRI, ...TRI, ...TRI.map((n) => n + 50), ...TRI.map((n, i) => (i % 3 === 0 ? n + 5 : n))]));
  const kept = keepComponents(comps, { x: [-1, 10] });
  assert.equal(kept.length, 2);
  const parts = assignParts(kept, [
    { name: "a", material: "a", pick: { near: { x: 5 } } },
    { name: "b", material: "b", pick: "largest" },
  ]);
  assert.equal(parts[0].component.min[0], 5);
  assert.equal(parts[1].component.triangles, 2);
  assert.throws(() => assignParts(kept, [{ name: "a", material: "a", pick: "largest" }]), /not named/);
});

test("transform puts the front on +Z and up on +Y", () => {
  const t = makeTransform("+x", "+z", 1, [0, 0, 0]);
  assert.deepEqual(t.point([1, 0, 0]), [0, 0, 1]);
  assert.deepEqual(t.point([0, 0, 1]), [0, 1, 0]);
  assert.deepEqual(t.point([0, 1, 0]), [1, 0, 0]);
});

const good = readFileSync(new URL("../models/stopwatch/model.yaml", import.meta.url), "utf8");

test("the stopwatch config validates", () => {
  const cfg = parseModelConfig(good);
  assert.equal(cfg.parts.length, 4);
  assert.deepEqual(cfg.discs.map((d) => d.name), ["screen", "mask", "glass", "interior"]);
  assert.equal(cfg.discs[0].segments, 64);
  assert.equal(cfg.discs[3].facing, "back");
});

test("config errors name the key path", () => {
  assert.throws(() => parseModelConfig(good + "\nbogus: 1\n"), /model\.bogus: unknown key/);
  assert.throws(() => parseModelConfig(good.replace("units: 0.001", "units: 0")), /model\.units: must be greater than 0/);
  assert.throws(() => parseModelConfig(good.replace(/^  front: \+x$/m, "  front: +w")), /model\.orient\.front/);
  assert.throws(() => parseModelConfig(good.replace(/^  up: \+y$/m, "  up: -x")), /different axes/);
  assert.throws(() => parseModelConfig(good.replace(/^smooth:.*$/m, "")), /model\.smooth: missing/);
  assert.throws(() => parseModelConfig(good.replace("radius: 22", "radius: big")), /model\.discs\[0\]\.radius/);
  assert.throws(() => parseModelConfig(good.replace("sha256: 48b2", "sha256: zz")), /sha256/);
});

test("disc config errors name the key path", () => {
  assert.throws(() => parseModelConfig(good.replace("facing: back", "facing: up")), /model\.discs\[3\]\.facing/);
  assert.throws(() => parseModelConfig(good.replace("uv: false }\n  - { name: glass", "uv: yes }\n  - { name: glass")), /model\.discs\[1\]\.uv/);
  assert.throws(() => parseModelConfig(good.replace("name: mask", "name: glass")), /duplicate node name "glass"/);
  assert.throws(() => parseModelConfig(good.replace("name: mask", "name: body")), /duplicate node name "body"/);
  assert.throws(() => parseModelConfig(good.replace("name: mask,", "nom: mask,")), /model\.discs\[1\]\.nom: unknown key/);
  assert.throws(() => parseModelConfig(good.replace(/^discs:/m, "glass: {}\ndiscs:")), /model\.glass: unknown key/);
});

test("front discs face +Z with UVs left to right, back discs face -Z and mirror u", () => {
  const front = disc(0, 0, 0, 1, 8, "front", true);
  assert.deepEqual([...front.normals.slice(0, 3)], [0, 0, 1]);
  assert.deepEqual([...front.uvs!.slice(2, 4)], [1, 0.5]); // +X vertex is the right edge, v centred
  const back = disc(0, 0, 0, 1, 8, "back", false);
  assert.deepEqual([...back.normals.slice(0, 3)], [0, 0, -1]);
  assert.equal(back.uvs, undefined);
  // winding: front fan is counter-clockwise seen from +Z, back is clockwise
  const area = (d: ReturnType<typeof disc>) => {
    const [a, b, c] = [d.indices[0], d.indices[1], d.indices[2]].map((i) => [d.positions[i * 3], d.positions[i * 3 + 1]]);
    return (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  };
  assert.ok(area(front) > 0 && area(back) < 0);
});

test("sources: exactly one of url and path, names default and are unique", () => {
  const url = `  - { url: "https://h/dir/My%20Case.STL", sha256: ${HEX}, licence: m, author: a, page: p, offset: [1, 2, 3], rotate: [0, 90, 0] }`;
  const cfg = parseModelConfig(model({ sources: `${SRC}\n${url}` }));
  assert.deepEqual(cfg.sources.map((s) => s.name), ["a", "My Case"]);
  assert.deepEqual(cfg.sources[0].offset, [0, 0, 0]);
  assert.deepEqual(cfg.sources[1].rotate, [0, 90, 0]);
  const both = SRC.replace("path: a.stl", "path: a.stl, url: https://h/a.stl");
  assert.throws(() => parseModelConfig(model({ sources: both })), /model\.sources\[0\]: give exactly one of url and path/);
  assert.throws(() => parseModelConfig(model({ sources: SRC.replace("path: a.stl, ", "") })), /exactly one of url and path/);
  assert.throws(() => parseModelConfig(model({ sources: `${SRC}\n${SRC}` })), /model\.sources\[1\]\.name: duplicate source name "a"/);
  assert.throws(() => parseModelConfig(model({ sources: SRC.replace(" }", ", offset: [1, 2] }") })), /sources\[0\]\.offset: expected \[x, y, z\]/);
  assert.throws(() => parseModelConfig(model({ sources: SRC.replace(" }", ", bogus: 1 }") })), /sources\[0\]\.bogus: unknown key/);
  assert.throws(() => parseModelConfig(model().replace(/^sources:\n.*$/m, "sources: []")), /model\.sources: expected a non-empty list/);
  assert.throws(() => parseModelConfig(model({ sources: SRC.replace(HEX, "abc") })), /sha256/);
  assert.throws(() => parseModelConfig(good.replace(/^sources:/m, "source:")), /model\.source: unknown key/);
  const withFile = parseModelConfig(model({ parts: "  - { name: body, material: body, pick: all, file: a }" }));
  assert.equal(withFile.parts[0].pick, "all");
  assert.deepEqual([withFile.discs, withFile.rects], [[], []]);
  assert.throws(() => parseModelConfig(model({ parts: "  - { name: body, material: body, pick: all, file: zz }" })), /parts\[0\]\.file: unknown source "zz"/);
});

test("offset and rotate place a file's vertices", () => {
  const soup = Float32Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  assert.deepEqual([...placeSoup(soup, [0, 0, 90], [10, 0, 0])], [10, 1, 0, 9, 0, 0, 10, 0, 1]);
  assert.deepEqual([...placeSoup(soup, [0, 90, 0], [0, 0, 0]).slice(0, 3)], [0, 0, -1]);
  assert.deepEqual([...placeSoup(soup, [90, 0, 0], [0, 0, 0]).slice(6, 9)], [0, -1, 0]);
  assert.equal(placeSoup(soup, [0, 0, 0], [0, 0, 0]), soup);
});

const at = (dx: number) => TRI.map((n, i) => (i % 3 === 0 ? n + dx : n));
test("pick file restricts to one source and pick all merges the rest", () => {
  const a = splitComponents(Float32Array.from([...TRI, ...at(10), ...at(20)]), "a");
  const b = splitComponents(Float32Array.from([...TRI, ...TRI, ...at(30)]), "b");
  const parts = assignParts([...a, ...b], [
    { name: "x", material: "x", pick: "largest", file: "a" },
    { name: "y", material: "y", pick: { near: { x: 30 } }, file: "b" },
    { name: "rest", material: "rest", pick: "all", file: "a" },
    { name: "rest-b", material: "rest", pick: "all", file: "b" },
  ]);
  assert.equal(parts[0].component.file, "a");
  assert.equal(parts[1].component.min[0], 30);
  assert.equal(parts[2].component.triangles, 2);
  assert.equal(parts[3].component.triangles, 2);
  assert.throws(() => assignParts(a, [{ name: "x", material: "x", pick: "largest", file: "b" }]), /no component left to pick in "b"/);
});

test("unclaimed components are listed with box and triangle count", () => {
  const comps = splitComponents(Float32Array.from([...TRI, ...TRI, ...at(10)]), "keys");
  assert.throws(
    () => assignParts(comps, [{ name: "x", material: "x", pick: "largest" }]),
    /not named[^]*keys #1: 1 triangles, min \[10, 0, 0\] max \[11, 1, 0\]/,
  );
});

test("rect: bounds, UVs and facing", () => {
  const f = rect(1, 2, 3, 4, 2, 0, 8, "front", true);
  assert.equal(f.positions.length, 15);
  assert.equal(f.indices.length, 12);
  assert.deepEqual([...f.positions.slice(3, 6)], [3, 3, 3]); // top-right corner
  assert.deepEqual([...f.uvs!.slice(2, 4)], [1, 1]);
  assert.deepEqual([...f.uvs!.slice(4, 6)], [0, 1]); // top-left: u = 0
  assert.deepEqual([...f.normals.slice(0, 3)], [0, 0, 1]);
  const b = rect(0, 0, 0, 4, 2, 0, 8, "back", true);
  assert.deepEqual([...b.normals.slice(0, 3)], [0, 0, -1]);
  assert.deepEqual([...b.uvs!.slice(2, 4)], [0, 1]); // seen from behind, +X is on the left
  assert.equal(rect(0, 0, 0, 4, 2, 0, 8, "back", false).uvs, undefined);
  const r = rect(0, 0, 0, 4, 2, 0.5, 4, "front", true);
  assert.equal(r.positions.length / 3, 1 + 4 * 5);
  const xs = Array.from({ length: r.positions.length / 3 }, (_, i) => r.positions[i * 3]);
  assert.equal(Math.max(...xs), 2);
  assert.equal(Math.min(...xs), -2);
});

test("rect config errors name the key path", () => {
  const rc = "rects:\n  - { name: r, material: r, center: [0, 0, 0], width: 4, height: 2, radius: 1, facing: front, uv: true }";
  const cfg = parseModelConfig(model({ extra: rc }));
  assert.equal(cfg.rects[0].segments, 8);
  assert.throws(() => parseModelConfig(model({ extra: rc.replace("radius: 1", "radius: 1.5") })), /rects\[0\]\.radius/);
  assert.throws(() => parseModelConfig(model({ extra: rc.replace("width: 4, ", "") })), /rects\[0\]\.width: missing/);
});

test("screen, simplify and maxKiB validation", () => {
  assert.deepEqual(parseModelConfig(model()).screen, { pixels: [10, 10], round: false, mono: false });
  const withScreen = (s: string) => model().replace(/^screen:.*$/m, `screen: ${s}`);
  assert.throws(() => parseModelConfig(withScreen("{ pixels: [0, 10] }")), /model\.screen\.pixels\[0\]: expected a positive integer/);
  assert.throws(() => parseModelConfig(withScreen("{ pixels: [10.5, 10] }")), /pixels\[0\]/);
  assert.throws(() => parseModelConfig(withScreen("{ pixels: [10] }")), /pixels: expected \[width, height\]/);
  assert.throws(() => parseModelConfig(withScreen("{ pixels: [1, 1], round: 1 }")), /screen\.round: expected true or false/);
  assert.throws(() => parseModelConfig(withScreen("{ pixels: [1, 1], colour: 1 }")), /screen\.colour: unknown key/);
  assert.throws(() => parseModelConfig(model().replace(/^screen:.*$/m, "")), /model\.screen: missing/);
  assert.deepEqual(parseModelConfig(model({ extra: "simplify: { ratio: 0.5, error: 0.01 }\nmaxKiB: 20" })).simplify, { ratio: 0.5, error: 0.01 });
  assert.throws(() => parseModelConfig(model({ extra: "simplify: { ratio: 2, error: 0.01 }" })), /simplify\.ratio/);
  assert.throws(() => parseModelConfig(model({ extra: "simplify: { ratio: 0.5, error: 0 }" })), /simplify\.error/);
  assert.throws(() => parseModelConfig(model({ extra: "maxKiB: 0" })), /model\.maxKiB: must be greater than 0/);
});

test("compress is an optional boolean, true by default", () => {
  assert.equal(parseModelConfig(model()).compress, true);
  assert.equal(parseModelConfig(model({ extra: "compress: false" })).compress, false);
  assert.throws(() => parseModelConfig(model({ extra: "compress: 1" })), /model\.compress: expected true or false/);
  assert.equal(parseModelConfig(good).compress, true);
});

test("parseMesh dispatches on the extension and names the supported ones", () => {
  assert.equal(parseMesh(binaryStl([TRI]), "x.STL").length, 9);
  assert.throws(() => parseMesh(new Uint8Array(4), "model.obj"), /unsupported mesh format "\.obj"; supported: \.stl/);
  assert.throws(() => parseMesh(new Uint8Array(4), "noext"), /\(no extension\)/);
});

