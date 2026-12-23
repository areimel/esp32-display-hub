// Build public/models/<id>.glb from models/<id>/model.yaml. Run from web/:
//   npx tsx scripts/models/build-model.ts [id...]
//   npx tsx scripts/models/build-model.ts --inspect <id | file | url>
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildModel, WEB } from "./build.ts";
import { inspect } from "./inspect.ts";

export { buildModel };

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--inspect") {
    if (args.length !== 2) throw new Error("usage: build-model.ts --inspect <id | file | url>");
    console.log((await inspect(args[1], WEB)).join("\n"));
    return;
  }
  const dir = join(WEB, "models");
  const targets = args.length ? args : readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory() && !n.startsWith("."));
  mkdirSync(join(WEB, "public", "models"), { recursive: true });
  for (const id of targets) {
    const { glb, report } = await buildModel(id);
    const out = join(WEB, "public", "models", `${id}.glb`);
    writeFileSync(out, glb);
    console.log([...report, `  wrote ${out}`].join("\n"));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
