// Builds the world map of the watch replicas from Natural Earth (public domain).
// Run: node packages/studio/scripts/worldmap.mjs [--svg <file>]   (needs the network and pnpm)
// The runtime needs current time zone rules. If Node's are too old, use the app's, from the repository root:
// ELECTRON_RUN_AS_NODE=1 pnpm --filter @display-hub/desktop exec electron ../../packages/studio/scripts/worldmap.mjs
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assign, mismatches } from "./worldmap/assign.mjs";
import { write } from "./worldmap/output.mjs";
import { pieces } from "./worldmap/source.mjs";

const RULES = "2026e";
if (process.versions.tz < RULES) throw new Error(`Time zone rules ${process.versions.tz} are older than ${RULES}. See the note at the top of this script.`);

const flag = process.argv.indexOf("--svg");
const svg = flag > 0 ? process.argv[flag + 1] : undefined;
if (flag > 0 && !svg) throw new Error("--svg needs a file name");
const target = fileURLToPath(new URL("../src/render/widgets/clock/replicas/shared/worldmap/world.generated.ts", import.meta.url));

const dir = mkdtempSync(join(tmpdir(), "worldmap-"));
try {
  const features = assign(dir, await pieces(dir));
  for (const line of mismatches(features)) console.warn(line);
  write(features, target, svg && resolve(svg));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
