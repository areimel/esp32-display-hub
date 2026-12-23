// Every 3D device is three files that must agree: models/<id>/model.yaml,
// public/models/<id>.glb and src/lib/device3d/devices/<id>.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseModelConfig } from "../scripts/models/config.ts";
import type { DeviceLook } from "../src/lib/device3d/types";

const WEB = resolve(import.meta.dirname, "..");
const LOOKS = join(WEB, "src/lib/device3d/devices");
const ids = readdirSync(join(WEB, "models"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
  .map((entry) => entry.name);

async function lookFor(id: string): Promise<DeviceLook> {
  const exported = Object.values(await import(join(LOOKS, `${id}.ts`))) as DeviceLook[];
  assert.equal(exported.length, 1, `${id}.ts exports exactly one DeviceLook`);
  return exported[0];
}

test("every device look file has a model folder", () => {
  const looks = readdirSync(LOOKS).filter((f) => f !== "index.ts").map((f) => f.replace(/\.ts$/, ""));
  assert.deepEqual(looks.sort(), [...ids].sort());
});

for (const id of ids) {
  test(`${id}: model.yaml, GLB and look agree`, async () => {
    const config = parseModelConfig(readFileSync(join(WEB, "models", id, "model.yaml"), "utf8"));
    const look = await lookFor(id);
    assert.equal(look.id, id);
    assert.equal(look.glb, `models/${id}.glb`);
    assert.ok(existsSync(join(WEB, "public", look.glb)), "the GLB is committed");
    assert.deepEqual(look.screen.pixels, config.screen.pixels, "screen pixels match model.yaml");
    assert.equal(!!look.screen.round, config.screen.round);
    assert.equal(!!look.screen.mono, config.screen.mono);
    // Every slot the pipeline writes has a material, so nothing falls back to the default.
    const slots = [...config.parts, ...config.discs, ...config.rects].map((p) => p.material);
    for (const slot of slots) assert.ok(slot in look.materials, `material for slot "${slot}"`);
    for (const slot of look.glassSlots ?? []) assert.ok(slots.includes(slot), `glass slot "${slot}" exists`);
  });
}
