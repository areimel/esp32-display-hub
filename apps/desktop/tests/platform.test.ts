import { chmod, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebSocketServer } from "ws";
import { createFetchText } from "../electron/platform/fetchText.ts";
import { createPlatform } from "../electron/platform/index.ts";
import { connectSocket } from "../electron/platform/socket.ts";

const userData = vi.hoisted(() => ({ dir: "" }));
vi.mock("electron", () => ({ app: { getPath: () => userData.dir }, net: {}, safeStorage: {} }));

async function serving(body: string, status: number, run: (url: string) => Promise<void>): Promise<void> {
  const server = createServer((_request, response) => response.writeHead(status).end(body)).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  } finally {
    server.close();
  }
}

describe("fetchText", () => {
  it("reads text, and refuses other protocols, errors, and large answers", async () => {
    await expect(createFetchText(fetch)("file:///etc/passwd")).rejects.toThrow("http");
    await serving("héllo", 200, async (url) => {
      expect(await createFetchText(fetch)(url)).toBe("héllo");
      await expect(createFetchText(fetch, { limit: 3 })(url)).rejects.toThrow("too large");
      await expect(createFetchText(fetch)(url, { signal: AbortSignal.abort() })).rejects.toThrow();
    });
    await serving("no", 404, async (url) => {
      await expect(createFetchText(fetch)(url)).rejects.toThrow("404");
    });
  });
});

describe("display socket", () => {
  it("keeps a greeting sent before the handler is attached, and closes once", async () => {
    const server = new WebSocketServer({ port: 0, host: "127.0.0.1", path: "/ws" });
    await new Promise((resolve) => server.once("listening", resolve));
    server.on("connection", (link) => link.send("hello"));
    const socket = await connectSocket("127.0.0.1", (server.address() as AddressInfo).port);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const messages = vi.fn();
    socket.onMessage = messages;
    expect(messages).toHaveBeenCalledWith("hello");
    const closed = vi.fn();
    socket.onClose = closed;
    socket.close();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledOnce());
    server.close();
  });

  it("rejects when nothing answers", async () => {
    await expect(connectSocket("127.0.0.1", 1)).rejects.toThrow("Could not reach");
  });
});

describe("library file", () => {
  const settings = { location: null, units: "metric", hour24: true, timeZone: null };
  const note = { type: "text", text: "Invented note", size: "m", align: "center" };
  const old = JSON.stringify({
    version: 1, settings, devices: [],
    screens: [{ id: "s1", name: "Note", layout: "full", theme: "light", cells: [note] }],
    playlists: [{ id: "p1", name: "Loop", items: [{ id: "i1", screenId: "s1", seconds: 10 }] }],
  });

  beforeEach(async () => { userData.dir = await mkdtemp(join(tmpdir(), "hub-library-")); });
  afterEach(async () => { await rm(userData.dir, { recursive: true, force: true }); });

  const platform = (log = vi.fn()) => createPlatform(vi.fn(), log);
  const file = (name: string) => join(userData.dir, name);
  const read = (name: string) => readFile(file(name), "utf8");
  const files = async () => (await readdir(userData.dir)).sort();

  it("migrates a version 1 file and keeps a copy of it", async () => {
    await writeFile(file("library.json"), old);
    const log = vi.fn();
    const host = platform(log);
    const library = await host.loadLibrary();
    expect(library).toMatchObject({ version: 2, widgets: [{ name: "Note" }], playlists: [{ id: "p1", pages: [{ id: "i1", seconds: 10 }] }] });
    expect(await read("library.v1.json")).toBe(old);
    await host.saveLibrary(library as Parameters<typeof host.saveLibrary>[0]);
    expect(JSON.parse(await read("library.json"))).toEqual(library);
    expect(await platform().loadLibrary()).toEqual(library);
    expect(await read("library.v1.json")).toBe(old);
    expect(log).not.toHaveBeenCalled();
  });

  it("never overwrites an earlier copy", async () => {
    await writeFile(file("library.json"), old);
    await writeFile(file("library.v1.json"), "earlier");
    expect(await platform().loadLibrary()).toMatchObject({ version: 2 });
    expect(await read("library.v1.json")).toBe("earlier");
  });

  it("does not save over a version 1 file it could not copy", async () => {
    await writeFile(file("library.json"), old);
    const dir = userData.dir;
    const log = vi.fn();
    const host = platform(log);
    await chmod(dir, 0o500);
    try {
      const library = await host.loadLibrary();
      expect(library).toMatchObject({ version: 2 });
      expect(log).toHaveBeenCalledOnce();
      await expect(host.saveLibrary(library as Parameters<typeof host.saveLibrary>[0])).rejects.toThrow();
      expect(await read("library.json")).toBe(old);
      await chmod(dir, 0o700);
      await host.saveLibrary(library as Parameters<typeof host.saveLibrary>[0]);
      expect(await read("library.v1.json")).toBe(old);
    } finally {
      await chmod(dir, 0o700);
    }
  });

  it("saves again when the version 1 file it still owes a copy of has gone", async () => {
    await writeFile(file("library.json"), old);
    const host = platform();
    await chmod(userData.dir, 0o500);
    try {
      const library = await host.loadLibrary();
      await chmod(userData.dir, 0o700);
      await rm(file("library.json"));
      await host.saveLibrary(library as Parameters<typeof host.saveLibrary>[0]);
      expect(await files()).toEqual(["library.json"]);
    } finally {
      await chmod(userData.dir, 0o700);
    }
  });

  it("sets a corrupt or invalid file aside, without a copy or its contents in the log", async () => {
    for (const content of ['{"version": 1, "secret-place"', '{"version": 1, "screens": "secret-place"}']) {
      await writeFile(file("library.json"), content);
      const log = vi.fn();
      expect(await platform(log).loadLibrary()).toBeNull();
      expect(await read("library.json.bad")).toBe(content);
      expect(await files()).toEqual(["library.json.bad"]);
      expect(log.mock.calls.join()).not.toContain("secret-place");
    }
  });
});
