import { Hub, type Library } from "@display-hub/core";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FakePlatform, library } from "../../../packages/core/tests/engine/fakes.ts";
import type { Io } from "../cli/command.ts";
import { run } from "../cli/run.ts";
import { createCliServer } from "../electron/cli/server.ts";
import { socketPath, type Access, type HostApi } from "../electron/cli/wire.ts";

/** The real engine and socket, with displays and the app's own jobs faked. */
export async function createRig(defaults: Library = library()) {
  const dir = mkdtempSync(join(tmpdir(), "dhub-"));
  const platform = new FakePlatform();
  // Paired before the engine starts, so that it loads their tokens.
  for (const { id } of defaults.devices) platform.add(id);
  // Not the fakes' startHub: the socket needs real timers.
  const hub = new Hub(platform, { defaults });
  await hub.start();
  const app = { access: "full" as Access, opened: 0, previews: [] as unknown[] };
  const host: HostApi = {
    info: async () => ({ version: "9.9", access: app.access }),
    open: async () => void app.opened++,
    preview: async (screen, panel) => {
      app.previews.push({ screen: screen.name, panel });
      return Buffer.from("png").toString("base64");
    },
    importPicture: async (file) => `data:image/png;base64,${file}`,
  };
  const server = createCliServer({ path: socketPath(dir), hub, host, access: () => app.access });
  await server.start();

  /** Runs one command as `dhub` would, and returns what it printed. */
  async function dhub(argv: string[], io: Partial<Io> = {}) {
    const out: string[] = [];
    const err: string[] = [];
    const code = await run(argv, {
      out: (line) => out.push(line), err: (line) => err.push(line), cwd: dir, launch: null,
      env: { DISPLAY_HUB_DATA_DIR: dir }, stdin: async () => "", ...io,
    });
    return { code, out: out.join("\n"), err: err.join("\n") };
  }
  /** The --json value of a command that has to succeed. */
  async function json(...argv: string[]): Promise<any> {
    const result = await dhub([...argv, "--json"]);
    if (result.code !== 0) throw new Error(`${argv.join(" ")}: ${result.err}`);
    return JSON.parse(result.out);
  }
  async function close(): Promise<void> {
    await server.stop();
    await hub.stop();
    rmSync(dir, { recursive: true, force: true });
  }
  return { dir, hub, platform, app, server, dhub, json, close };
}
export type Rig = Awaited<ReturnType<typeof createRig>>;
