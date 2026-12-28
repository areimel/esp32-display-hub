import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { device, library } from "../../../packages/core/tests/engine/fakes.ts";
import { coverage, groups } from "../cli/table.ts";
import { displayReport } from "../cli/commands/displayReport.ts";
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
      app: { version: "9.9", access: "full" }, widgets: 3, playlists: 2,
      displays: [{ id: "d1", name: "Kitchen", showing: { kind: "playlist", id: "p1", name: "List p1" } }],
    });
    expect((await rig.dhub(["status"])).out).toContain("Kitchen");
  });

  it("separates wrong usage, failure and an app that is not there", async () => {
    for (const argv of [["nonsense"], ["screens", "list"], ["widgets"], ["widgets", "show"], ["status", "extra"], ["status", "--yes"], ["displays", "brightness", "d1", "101"]]) {
      expect(await rig.dhub(argv), argv.join(" ")).toMatchObject({ code: 2, out: "" });
    }
    const missing = await rig.dhub(["widgets", "show", "nope", "--json"]);
    expect(missing).toMatchObject({ code: 1, out: "" });
    expect(JSON.parse(missing.err)).toEqual({ error: 'There is no widget called "nope".' });
    await rig.server.stop();
    const gone = await rig.dhub(["status"]);
    expect(gone.code).toBe(3);
    expect(gone.err).toContain("Settings > Command line");
  });

  it("says why a read only app refuses", async () => {
    rig.app.access = "read";
    const result = await rig.dhub(["widgets", "rename", "a", "Other"]);
    expect(result).toMatchObject({ code: 1, err: expect.stringContaining("read only") });
    expect((await rig.dhub(["widgets", "list"])).code).toBe(0);
  });

  it("finds by name without case, and lists ids when a name is shared", async () => {
    expect((await rig.json("widgets", "show", "widget A")).id).toBe("a");
    const library = (await rig.hub.getState()).library;
    await rig.hub.saveWidget({ ...library.widgets[1]!, name: "widget A" }); // the app itself allows a shared name
    const result = await rig.dhub(["widgets", "show", "Widget a"]);
    expect(result.code).toBe(1);
    expect(result.err).toContain("a, b");
  });

  it("deletes and removes only with --yes, saying what else changes", async () => {
    for (const [argv, mention] of [
      [["widgets", "delete", "a"], "List p1 (page 1); List p2 (page 2)"],
      [["playlists", "delete", "p1"], "Kitchen"],
      [["displays", "remove", "kitchen"], "showing List p1"],
    ] as const) {
      const result = await rig.dhub([...argv]);
      expect(result.code).toBe(2);
      expect(result.err).toContain(mention);
      expect(result.err).toContain("--yes");
    }
    expect((await rig.hub.getState()).library.widgets).toHaveLength(3);
    for (const argv of [["widgets", "delete", "a"], ["playlists", "delete", "p1"], ["displays", "remove", "d1"]]) {
      await rig.json(...argv, "--yes");
    }
    const { library: left } = await rig.hub.getState();
    expect([left.widgets.length, left.playlists.length, left.devices.length]).toEqual([2, 1, 0]);
  });

  it("changes a display and pairs a new one", async () => {
    expect(await rig.json("displays", "brightness", "Kitchen", "100")).toMatchObject({ brightness: 100 });
    expect((await rig.hub.getState()).library.devices[0]!.brightness).toBe(255);
    expect(await rig.json("displays", "playlist", "Kitchen", "none")).toMatchObject({ showing: null });
    expect((await rig.dhub(["displays", "next", "Kitchen"])).code).toBe(1);
    for (const argv of [["List p1", "--widget", "a"], ["List p1", "--theme", "light"], ["--widget", "a", "--theme", "blue"]]) {
      expect((await rig.dhub(["displays", "playlist", "Kitchen", ...argv])).code, argv.join(" ")).toBe(2);
    }
    const fresh = rig.platform.add("d2");
    fresh.token = null;
    delete rig.platform.tokens["d2"];
    await rig.json("displays", "pair", "d2.local");
    expect((await rig.dhub(["displays", "pair", "--code", "000000"])).err).toContain("Try the code again");
    expect(await rig.json("displays", "pair", "--code", "123456", "--name", "Desk", "--playlist", "List p2"))
      .toMatchObject({ id: "d2", name: "Desk", address: "d2.local:7780", showing: { kind: "playlist", id: "p2" } });
  });

  it("creates a clock widget and shows it directly on a display", async () => {
    const clock = await rig.json("widgets", "create", "clock", "--option", "face=analog");
    expect(clock).toMatchObject({ name: "Analog clock", widget: { type: "clock", face: "analog" } });
    expect(await rig.json("displays", "playlist", "Kitchen", "--widget", "analog clock", "--theme", "light"))
      .toMatchObject({ showing: { kind: "widget", id: clock.id, name: "Analog clock", theme: "light" }, page: null });
    expect((await rig.hub.getState()).library.devices[0]!.show).toEqual({ kind: "widget", id: clock.id, theme: "light" });
    expect((await rig.dhub(["displays", "list"])).out).toContain("widget Analog clock (light)");
    const refused = await rig.dhub(["widgets", "delete", "Analog clock"]);
    expect(refused).toMatchObject({ code: 2, err: expect.stringContaining("nothing to show: Kitchen") });
  });

  it("lists what deleting a widget in use affects", async () => {
    await rig.json("playlists", "create", "Solo", "b");
    await rig.json("displays", "playlist", "Kitchen", "Solo");
    const { err, code } = await rig.dhub(["widgets", "delete", "b"]);
    expect(code).toBe(2);
    expect(err).toContain("Its cells are emptied in: List p1 (page 2); Solo (page 1).");
    expect(err).toContain("Pages left empty are removed: List p1 (1 page); Solo (1 page).");
    expect(err).toContain("nothing to show: Kitchen.");
    await rig.json("widgets", "delete", "b", "--yes");
    const { library: left } = await rig.hub.getState();
    expect(left.playlists.map((p) => p.pages.length)).toEqual([1, 2, 0]);
  });

  it("reports no page for one that is not in the playlist the display plays", async () => {
    await rig.json("playlists", "create", "Solo", "b");
    const state = await rig.hub.getState();
    const status = { ...state.status.d1!, link: "offline" as const, pageId: "p1-b", pageIndex: 2 };
    const [kitchen] = state.library.devices;
    const solo = state.library.playlists.at(-1)!;
    const stale = { ...state, status: { d1: status } };
    expect(displayReport(stale, { ...kitchen!, show: { kind: "playlist", id: solo.id } }).page).toBeNull();
    expect(displayReport(stale, kitchen!).page).toEqual({ id: "p1-b", number: 2, of: 2 });
  });

  it("previews a widget or a page at a display's size or a given one, from the folder it was run in", async () => {
    await rig.json("widgets", "preview", "a", "--out", "a.png", "--display", "Kitchen");
    expect(readFileSync(join(rig.dir, "a.png"), "utf8")).toBe("png");
    await rig.json("playlists", "preview", "List p1", "2", "--out", "b.png", "--size", "240x240", "--round");
    const scene = (text: string) => ({ layout: "full", cells: [{ widget: { type: "text", text }, theme: "dark" }] });
    expect(rig.app.previews).toMatchObject([
      { scene: scene("a"), panel: { w: 32, h: 32, round: false, mono: false } },
      { scene: scene("b"), panel: { w: 240, h: 240, round: true, mono: false } },
    ]);
    expect((await rig.dhub(["widgets", "preview", "a", "--out", "c.png", "--size", "huge"])).code).toBe(2);
    expect((await rig.dhub(["playlists", "preview", "List p1", "3", "--out", "c.png"])).code).toBe(2);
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
    expect((await rig.json("schema", "widget")).properties).toHaveProperty("widget");
    expect((await rig.json("guide")).guide).toContain("never");
    expect((await rig.dhub(["help", "widgets", "set"])).out).toContain("--option");
    expect((await rig.dhub(["displays", "--help"])).out).toContain("displays pair");
  });

  it("watches until the app goes away", async () => {
    const lines: string[] = [];
    const watching = rig.dhub(["watch", "--json"], { out: (line) => lines.push(line) });
    await vi.waitFor(() => expect(lines.length).toBeGreaterThan(0));
    await rig.json("playlists", "rename", "List p1", "Renamed");
    await vi.waitFor(() => expect(lines.at(-1)).toContain("Renamed"));
    await rig.server.stop();
    expect((await watching).code).toBe(3);
  });
});
