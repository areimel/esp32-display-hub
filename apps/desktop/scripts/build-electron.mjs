import { build, context } from "esbuild";
import { dirname, join } from "node:path";

const root = dirname(import.meta.dirname);
const options = {
  absWorkingDir: root,
  entryPoints: { main: "electron/main.ts", preload: "electron/preload.ts", framePreload: "electron/framePreload.ts" },
  outdir: join(root, "dist-electron"),
  outExtension: { ".js": ".cjs" }, // the package is "type": "module"
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  // ws loads these native speed-ups only if they are installed.
  external: ["electron", "bufferutil", "utf-8-validate"],
  sourcemap: true,
};

if (process.argv.includes("--watch")) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}
