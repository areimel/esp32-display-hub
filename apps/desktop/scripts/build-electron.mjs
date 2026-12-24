import { build, context } from "esbuild";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = dirname(import.meta.dirname);
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const options = {
  absWorkingDir: root,
  entryPoints: { main: "electron/main.ts", preload: "electron/preload.ts", framePreload: "electron/framePreload.ts", setupPreload: "electron/setupPreload.ts", cli: "cli/main.ts" },
  outdir: join(root, "dist-electron"),
  outExtension: { ".js": ".cjs" }, // the package is "type": "module"
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  // ws loads these native speed-ups only if they are installed.
  external: ["electron", "bufferutil", "utf-8-validate"],
  sourcemap: true,
  // For the command line: its guide is text inside the bundle, and it cannot ask Electron its version.
  loader: { ".md": "text" },
  define: { DHUB_VERSION: JSON.stringify(version) },
};

if (process.argv.includes("--watch")) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}
