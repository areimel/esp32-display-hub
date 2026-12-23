import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { dirname } from "node:path";
import { sandboxArgs } from "./lib/sandbox.mjs";

const root = dirname(import.meta.dirname);

const freePort = (port) => new Promise((resolve) => {
  const server = createServer()
    .once("error", () => resolve(freePort(port + 1)))
    .once("listening", () => server.close(() => resolve(port)))
    .listen(port, "localhost");
});

const children = [];
const stop = (code = 0) => {
  children.forEach((c) => c.kill("SIGTERM"));
  process.exit(code);
};
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());

const run = (cmd, args, env = {}) => {
  const child = spawn(cmd, args, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } });
  children.push(child);
  return child;
};
const done = (child) => new Promise((resolve) => child.on("exit", resolve));

const port = await freePort(Number(process.env.DISPLAY_HUB_DEV_PORT) || 5173);
const url = `http://localhost:${port}`;
if (await done(run("node", ["scripts/build-electron.mjs"]))) stop(1);
run("node", ["scripts/build-electron.mjs", "--watch"]);
run("pnpm", ["exec", "vite", "--port", String(port), "--strictPort"]).on("exit", () => stop(1));
for (let tries = 0; !(await fetch(url).then((r) => r.ok, () => false)); tries++) {
  if (tries > 150) stop(1);
  await new Promise((r) => setTimeout(r, 200));
}
// Extra arguments go to Electron, e.g. `pnpm dev --ozone-platform=headless`.
run("pnpm", ["exec", "electron", ...sandboxArgs(), ...process.argv.slice(2), "."], { VITE_DEV_SERVER_URL: `${url}/` }).on("exit", () => stop());
