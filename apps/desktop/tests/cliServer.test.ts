import type { HubApi, HubState } from "@display-hub/core";
import { chmodSync, existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCliServer } from "../electron/cli/server.ts";
import { createCliSettings } from "../electron/cli/settings.ts";
import type { Setup } from "../electron/setup/index.ts";
import { dataDir, socketPath, type Access, type HostApi } from "../electron/cli/wire.ts";

let dir: string;
let access: Access;
let push: (state: HubState) => void;
const unsubscribe = vi.fn();
const hub = {
  getState: vi.fn(async () => ({ n: 0 })), deleteScreen: vi.fn(async () => undefined), stop: vi.fn(),
  subscribe: vi.fn((listener: (state: HubState) => void) => { push = listener; return unsubscribe; }),
};
const host = { info: vi.fn(async () => ({ version: "1", access })), open: vi.fn(), preview: vi.fn(), importPicture: vi.fn() };
const setup = { onProgress: vi.fn(() => () => undefined) };
let server: ReturnType<typeof createCliServer>;

beforeEach(async () => {
  vi.clearAllMocks();
  dir = mkdtempSync(join(tmpdir(), "dhub-"));
  access = "full";
  server = createCliServer({ path: socketPath(dir), hub: hub as unknown as HubApi, host: host as unknown as HostApi, setup: setup as unknown as Setup, access: () => access });
  await server.start();
});
afterEach(async () => {
  await server.stop();
  rmSync(dir, { recursive: true, force: true });
});

/** Sends raw text and collects the lines until the app hangs up. */
function raw(text: string, onLine?: (line: unknown) => void): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const socket = connect(socketPath(dir), () => socket.write(text));
    let buffer = "";
    const lines: unknown[] = [];
    socket.on("data", (chunk) => {
      buffer += chunk;
      for (let end; (end = buffer.indexOf("\n")) >= 0; buffer = buffer.slice(end + 1)) {
        lines.push(JSON.parse(buffer.slice(0, end)));
        onLine?.(lines.at(-1));
      }
    });
    socket.on("error", reject);
    socket.on("close", () => resolve(lines));
  });
}
const call = async (method: unknown, ...args: unknown[]) => (await raw(`${JSON.stringify({ method, args })}\n`))[0];

describe("command line socket", () => {
  it("is private to the user, and replaces one left by a crash", async () => {
    expect(statSync(socketPath(dir)).mode & 0o777).toBe(0o600);
    await server.stop();
    expect(existsSync(socketPath(dir))).toBe(false);
    writeFileSync(socketPath(dir), "");
    chmodSync(socketPath(dir), 0o666);
    await server.start();
    expect(statSync(socketPath(dir)).mode & 0o777).toBe(0o600);
    expect(await call("info")).toMatchObject({ ok: true });
  });

  it("answers hub and host calls, checking arguments", async () => {
    expect(await call("deleteScreen", "a")).toEqual({ ok: true });
    expect(hub.deleteScreen).toHaveBeenCalledWith("a");
    expect(await call("deleteScreen")).toMatchObject({ ok: false });
    expect(await call("info")).toEqual({ ok: true, value: { version: "1", access: "full" } });
  });

  it("refuses unknown calls and nonsense", async () => {
    for (const method of ["stop", "subscribe", "constructor", "__proto__", "configure", 4, null]) {
      expect(await call(method)).toMatchObject({ ok: false });
    }
    for (const text of ["not json\n", "null\n", "[]\n"]) expect((await raw(text))[0]).toMatchObject({ ok: false });
    expect(hub.stop).not.toHaveBeenCalled();
  });

  it("changes nothing when read only", async () => {
    access = "read";
    expect(await call("deleteScreen", "a")).toMatchObject({ ok: false, message: expect.stringContaining("read only") });
    expect(hub.deleteScreen).not.toHaveBeenCalled();
    expect(await call("getState")).toMatchObject({ ok: true });
  });

  it("streams changes until it is switched off", async () => {
    let seen = 0;
    const lines = raw(`${JSON.stringify({ method: "watch", args: [] })}\n`, () => { seen++; });
    await vi.waitFor(() => expect(seen).toBe(1));
    push({ n: 1 } as unknown as HubState);
    await vi.waitFor(() => expect(seen).toBe(2));
    await server.stop();
    expect(await lines).toEqual([{ event: { n: 0 } }, { event: { n: 1 } }]);
    await vi.waitFor(() => expect(unsubscribe).toHaveBeenCalled());
    await expect(call("info")).rejects.toThrow();
  });
});

describe("command line settings", () => {
  it("is off until turned on, and stays private", async () => {
    const store = createCliSettings(dir, () => undefined);
    expect(await store.load()).toEqual({ enabled: false, access: "full" });
    await store.save({ enabled: true, access: "read" });
    expect(await store.load()).toEqual({ enabled: true, access: "read" });
    expect(statSync(join(dir, "cli.json")).mode & 0o777).toBe(0o600);
  });
  it("finds the app's folder without Electron", () => {
    expect(dataDir({ XDG_CONFIG_HOME: "/c" })).toBe("/c/Display Hub");
    expect(dataDir({ DISPLAY_HUB_DATA_DIR: "/d" })).toBe("/d");
  });
});
