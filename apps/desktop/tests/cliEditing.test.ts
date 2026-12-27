import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRig, type Rig } from "./cliRig.ts";

let rig: Rig;
beforeEach(async () => (rig = await createRig()));
afterEach(() => rig.close());

const places = (...names: [string, string][]) => JSON.stringify({
  results: names.map(([name, admin1]) => ({ name, admin1, latitude: 1, longitude: 2 })),
});

describe("dhub screens", () => {
  it("builds a screen cell by cell", async () => {
    const made = await rig.json("screens", "create", "Morning", "--layout", "hero");
    expect(made).toMatchObject({ name: "Morning", layout: "hero", cells: [null, null, null] });
    await rig.json("screens", "set", "morning", "1", "clock", "--option", "face=analog", "--option", "showDate=false");
    await rig.json("screens", "set", "Morning", "1", "clock", "--option", "showDate=true");
    await rig.json("screens", "set", "Morning", "2", "news", "--option", "count=2");
    writeFileSync(join(rig.dir, "p.jpg"), "abc");
    const screen = await rig.json("screens", "set", "Morning", "3", "image", "--file", "p.jpg", "--option", "fit=contain");
    expect(screen.cells).toMatchObject([
      { type: "clock", face: "analog", showDate: true },
      { type: "news", count: 2 },
      { type: "image", fit: "contain", src: "data:image/png;base64,YWJj" },
    ]);
    const world = await rig.json("screens", "set", "Morning", "1", "clock", "--option", "face=c3437", "--option", "worldTime=true", "--option", "city3=off");
    expect(world.cells[0]).toEqual({ type: "clock", face: "c3437", showDate: true, worldTime: true, city1: "LON", city2: "TYO", city3: "off" });
    expect((await rig.json("screens", "swap", "Morning", "1", "2")).cells[0].type).toBe("news");
    expect((await rig.dhub(["screens", "layout", "Morning", "full"])).out).toContain("Dropped: clock, image");
  });

  it("refuses bad cells, widgets and values without saving", async () => {
    const before = (await rig.hub.getState()).library.screens;
    for (const argv of [["2", "text"], ["0", "text"], ["1", "gauge"], ["1", "text", "--option", "colour=red"], ["1", "clock", "--option", "showDate=maybe"]]) {
      expect((await rig.dhub(["screens", "set", "a", ...argv])).code, argv.join(" ")).toBe(2);
    }
    expect(await rig.dhub(["screens", "set", "a", "1", "news", "--option", "count=20"])).toMatchObject({ code: 1, err: expect.stringContaining("between 1 and 8") });
    expect((await rig.hub.getState()).library.screens).toEqual(before);
  });

  it("saves a whole screen, shortens pictures in text and will not save the short form", async () => {
    const src = `data:image/png;base64,${"A".repeat(5000)}`;
    const screen = { name: "Photo", layout: "full", cells: [{ type: "image", src }] };
    const saved = await rig.dhub(["screens", "save", "-", "--json"], { stdin: async () => JSON.stringify(screen) });
    expect(saved.code).toBe(0);
    expect((await rig.json("screens", "show", "Photo")).cells[0].src).toBe(src);
    const shown = (await rig.dhub(["screens", "show", "Photo"])).out;
    expect(shown.length).toBeLessThan(500);
    writeFileSync(join(rig.dir, "s.json"), shown);
    expect(await rig.dhub(["screens", "save", "s.json"])).toMatchObject({ code: 1, err: expect.stringContaining("shortened") });
  });
});

describe("dhub playlists and settings", () => {
  it("edits a playlist by position", async () => {
    const made = await rig.json("playlists", "create", "Evening", "a", "Screen b", "--seconds", "60");
    expect(made.items.map((i: any) => [i.screenId, i.seconds])).toEqual([["a", 60], ["b", 60]]);
    await rig.json("playlists", "add", "evening", "c");
    await rig.json("playlists", "move", "Evening", "3", "1");
    await rig.json("playlists", "time", "Evening", "2", "90");
    const edited = await rig.json("playlists", "remove", "Evening", "3");
    expect(edited.items.map((i: any) => [i.screenId, i.seconds])).toEqual([["c", 30], ["a", 90]]);
    for (const argv of [["time", "Evening", "1", "2"], ["remove", "Evening", "3"], ["add", "Evening", "a", "--seconds", "1.5"]]) {
      expect((await rig.dhub(["playlists", ...argv])).code).toBe(2);
    }
    const copy = await rig.json("playlists", "duplicate", "Evening");
    expect(copy).toMatchObject({ name: "Evening copy" });
    expect(copy.id).not.toBe(made.id);
  });

  it("sets settings, and asks when a place name is shared", async () => {
    rig.platform.fetchText = async () => places(["London", "England"], ["London", "Ontario"], ["Londonderry", "Ulster"]);
    const unclear = await rig.dhub(["settings", "set", "location=London"]);
    expect(unclear.code).toBe(1);
    expect(unclear.err).toContain("London, Ontario");
    expect(unclear.err).not.toContain("Londonderry");
    expect(await rig.json("settings", "set", "location=London, England", "units=imperial", "clock=12", "timezone=Europe/London"))
      .toEqual({ location: { name: "London", lat: 1, lon: 2 }, units: "imperial", hour24: false, timeZone: "Europe/London" });
    expect(await rig.json("settings", "set", "location=none", "timezone=none")).toMatchObject({ location: null, timeZone: null });
    expect((await rig.dhub(["settings", "set", "timezone=Mars/Base"])).code).toBe(1);
    expect((await rig.dhub(["settings", "set", "volume=3"])).code).toBe(2);
  });
});
