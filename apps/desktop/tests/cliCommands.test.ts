import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { device, library } from "../../../packages/core/tests/engine/fakes.ts";
import { coverage, groups } from "../cli/table.ts";
import { createRig, type Rig } from "./cliRig.ts";

let rig: Rig;
beforeEach(async () => (rig = await createRig(library([device("d1", { name: "Kitchen" })]))));
afterEach(() => rig.close());

describe("dhub basics", () => {
  it("names a command for every hub call", () => {
    const names = groups.flatMap((g) => g.commands.map((c) => c.name));
    for (const command of Object.values(coverage)) expect(names).toContain(command);
  });

  it("gives an overview as one JSON value", async () => {
    const result = await rig.dhub(["status", "--json"]);
    expect(result).toMatchObject({ code: 0, err: "" });
    expect(JSON.parse(result.out)).toMatchObject({
      app: { version: "9.9", access: "full" }, screens: 3, playlists: 2,
      displays: [{ id: "d1", name: "Kitchen", playlist: { id: "p1" } }],
    });
    expect((await rig.dhub(["status"])).out).toContain("Kitchen");
  });

  it("separates wrong usage, failure and an app that is not there", async () => {
    for (const argv of [["nonsense"], ["screens"], ["screens", "show"], ["status", "extra"], ["status", "--yes"], ["displays", "brightness", "d1", "101"]]) {
      expect(await rig.dhub(argv), argv.join(" ")).toMatchObject({ code: 2, out: "" });
    }
    const missing = await rig.dhub(["screens", "show", "nope", "--json"]);
    expect(missing).toMatchObject({ code: 1, out: "" });
    expect(JSON.parse(missing.err)).toEqual({ error: 'There is no screen called "nope".' });
    await rig.server.stop();
    const gone = await rig.dhub(["status"]);
    expect(gone.code).toBe(3);
    expect(gone.err).toContain("Settings > Command line");
  });

  it("says why a read only app refuses", async () => {
    rig.app.access = "read";
    const result = await rig.dhub(["screens", "rename", "a", "Other"]);
    expect(result).toMatchObject({ code: 1, err: expect.stringContaining("read only") });
    expect((await rig.dhub(["screens", "list"])).code).toBe(0);
  });

  it("finds by name without case, and lists ids when a name is shared", async () => {
    expect((await rig.json("screens", "show", "screen A")).id).toBe("a");
    await rig.json("screens", "rename", "b", "Screen a");
    const result = await rig.dhub(["screens", "show", "Screen a"]);
    expect(result.code).toBe(1);
    expect(result.err).toContain("a, b");
  });

  it("deletes and removes only with --yes, saying what else changes", async () => {
    for (const [argv, mention] of [
      [["screens", "delete", "a"], "List p1, List p2"],
      [["playlists", "delete", "p1"], "Kitchen"],
      [["displays", "remove", "kitchen"], "List p1"],
    ] as const) {
      const result = await rig.dhub([...argv]);
      expect(result.code).toBe(2);
      expect(result.err).toContain(mention);
      expect(result.err).toContain("--yes");
    }
    expect((await rig.hub.getState()).library.screens).toHaveLength(3);
    for (const argv of [["screens", "delete", "a"], ["playlists", "delete", "p1"], ["displays", "remove", "d1"]]) {
      await rig.json(...argv, "--yes");
    }
    const { library: left } = await rig.hub.getState();
    expect([left.screens.length, left.playlists.length, left.devices.length]).toEqual([2, 1, 0]);
  });

  it("changes a display and pairs a new one", async () => {
    expect(await rig.json("displays", "brightness", "Kitchen", "100")).toMatchObject({ brightness: 100 });
    expect((await rig.hub.getState()).library.devices[0]!.brightness).toBe(255);
    expect(await rig.json("displays", "playlist", "Kitchen", "none")).toMatchObject({ playlist: null });
    const fresh = rig.platform.add("d2");
    fresh.token = null;
    delete rig.platform.tokens["d2"];
    await rig.json("displays", "pair", "d2.local");
    expect((await rig.dhub(["displays", "pair", "--code", "000000"])).err).toContain("Try the code again");
    expect(await rig.json("displays", "pair", "--code", "123456", "--name", "Desk", "--playlist", "List p2"))
      .toMatchObject({ id: "d2", name: "Desk", address: "d2.local:7780", playlist: { id: "p2" } });
  });

  it("previews at a display's size or a given one, from the folder it was run in", async () => {
    await rig.json("screens", "preview", "a", "--out", "a.png", "--display", "Kitchen");
    expect(readFileSync(join(rig.dir, "a.png"), "utf8")).toBe("png");
    await rig.json("screens", "preview", "a", "--out", "b.png", "--size", "240x240", "--round");
    expect(rig.app.previews).toEqual([
      { screen: "Screen a", panel: { w: 32, h: 32, round: false, mono: false } },
      { screen: "Screen a", panel: { w: 240, h: 240, round: true, mono: false } },
    ]);
    expect((await rig.dhub(["screens", "preview", "a", "--out", "c.png", "--size", "huge"])).code).toBe(2);
  });

  it("opens the window, or starts an installed app", async () => {
    await rig.json("open");
    expect(rig.app.opened).toBe(1);
    await rig.server.stop();
    expect(await rig.dhub(["open"])).toMatchObject({ code: 3, err: expect.stringContaining("pnpm dev") });
    const launch = vi.fn();
    expect((await rig.dhub(["open"], { launch })).code).toBe(0);
    expect(launch).toHaveBeenCalledOnce();
  });

  it("works without the app for schema, guide and help", async () => {
    await rig.server.stop();
    expect((await rig.json("schema", "screen")).properties).toHaveProperty("cells");
    expect((await rig.json("guide")).guide).toContain("never");
    expect((await rig.dhub(["help", "screens", "set"])).out).toContain("--option");
    expect((await rig.dhub(["displays", "--help"])).out).toContain("displays pair");
  });

  it("watches until the app goes away", async () => {
    const lines: string[] = [];
    const watching = rig.dhub(["watch", "--json"], { out: (line) => lines.push(line) });
    await vi.waitFor(() => expect(lines.length).toBeGreaterThan(0));
    await rig.json("screens", "rename", "a", "Renamed");
    await vi.waitFor(() => expect(lines.at(-1)).toContain("Renamed"));
    await rig.server.stop();
    expect((await watching).code).toBe(3);
  });
});
