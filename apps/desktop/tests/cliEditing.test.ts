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

describe("dhub widgets", () => {
  it("makes a widget and changes its options", async () => {
    const made = await rig.json("widgets", "create", "clock", "--name", "Morning", "--option", "face=analog", "--option", "showDate=false");
    expect(made).toMatchObject({ name: "Morning", widget: { type: "clock", face: "analog", showDate: false } });
    expect(await rig.json("widgets", "create", "news", "--name", "Morning")).toMatchObject({ name: "Morning 2" });
    const world = await rig.json("widgets", "set", "morning", "--option", "face=c3437", "--option", "worldTime=true", "--option", "city3=off");
    expect(world.widget).toEqual({ type: "clock", face: "c3437", showDate: false, worldTime: true, city1: "LON", city2: "TYO", city3: "off" });
    writeFileSync(join(rig.dir, "p.jpg"), "abc");
    const image = await rig.json("widgets", "create", "image", "--file", "p.jpg", "--option", "fit=contain");
    expect(image.widget).toEqual({ type: "image", fit: "contain", src: "data:image/png;base64,YWJj" });
    expect(await rig.json("widgets", "duplicate", "Morning")).toMatchObject({ name: "Morning copy" });
  });

  it("refuses bad types, options, values and names without saving", async () => {
    const before = (await rig.hub.getState()).library.widgets;
    for (const argv of [
      ["create", "gauge"], ["set", "a"], ["set", "a", "--option", "colour=red"], ["set", "a", "--file", "x.png"],
      ["create", "clock", "--option", "showDate=maybe"],
    ]) {
      expect((await rig.dhub(["widgets", ...argv])).code, argv.join(" ")).toBe(2);
    }
    expect(await rig.dhub(["widgets", "create", "news", "--option", "count=20"])).toMatchObject({ code: 1, err: expect.stringContaining("between 1 and 8") });
    expect((await rig.json("widgets", "create", "text", "--name", "widget A")).name).toBe("widget A 2");
    await rig.json("widgets", "delete", "widget A 2", "--yes");
    expect(await rig.dhub(["widgets", "rename", "a", "widget B"])).toMatchObject({ code: 1, err: expect.stringContaining("already") });
    expect(await rig.dhub(["widgets", "rename", "a", "Widget b"])).toMatchObject({ code: 1, err: expect.stringContaining("already") });
    const retyped = JSON.stringify({ id: "a", name: "Widget a", widget: { type: "date" } });
    expect(await rig.dhub(["widgets", "save", "-"], { stdin: async () => retyped })).toMatchObject({ code: 1, err: expect.stringContaining("type cannot change") });
    expect((await rig.hub.getState()).library.widgets).toEqual(before);
  });

  it("saves a whole widget, shortens pictures in text and will not save the short form", async () => {
    const src = `data:image/png;base64,${"A".repeat(5000)}`;
    const widget = { name: "Photo", widget: { type: "image", src } };
    const saved = await rig.dhub(["widgets", "save", "-", "--json"], { stdin: async () => JSON.stringify(widget) });
    expect(saved.code).toBe(0);
    expect((await rig.json("widgets", "show", "Photo")).widget.src).toBe(src);
    const shown = (await rig.dhub(["widgets", "show", "Photo"])).out;
    expect(shown.length).toBeLessThan(500);
    writeFileSync(join(rig.dir, "s.json"), shown);
    expect(await rig.dhub(["widgets", "save", "s.json"])).toMatchObject({ code: 1, err: expect.stringContaining("shortened") });
  });
});

describe("dhub playlists and settings", () => {
  const contents = (playlist: any) => playlist.pages.map((p: any) => [p.cells.map((c: any) => c?.widgetId ?? null), p.seconds]);

  it("edits a playlist by page", async () => {
    const made = await rig.json("playlists", "create", "Evening", "a", "Widget b", "--seconds", "60");
    expect(contents(made)).toEqual([[["a"], 60], [["b"], 60]]);
    await rig.json("playlists", "add", "evening", "c");
    await rig.json("playlists", "move", "Evening", "3", "1");
    await rig.json("playlists", "time", "Evening", "2", "90");
    expect(contents(await rig.json("playlists", "remove", "Evening", "3"))).toEqual([[["c"], 30], [["a"], 90]]);
    for (const argv of [["time", "Evening", "1", "2"], ["remove", "Evening", "3"], ["add", "Evening", "a", "--seconds", "1.5"]]) {
      expect((await rig.dhub(["playlists", ...argv])).code).toBe(2);
    }
    const copy = await rig.json("playlists", "duplicate", "Evening");
    expect(copy).toMatchObject({ name: "Evening copy" });
    expect(copy.id).not.toBe(made.id);
  });

  it("builds a two cell page with a light cell", async () => {
    await rig.json("playlists", "create", "Desk");
    await rig.json("playlists", "page", "Desk", "--layout", "columns", "--seconds", "45");
    await rig.json("playlists", "cell", "Desk", "1", "1", "a");
    const built = await rig.json("playlists", "cell", "Desk", "1", "2", "Widget b", "--theme", "light");
    expect(built.pages).toMatchObject([
      { layout: "columns", seconds: 45, cells: [{ widgetId: "a", theme: "dark" }, { widgetId: "b", theme: "light" }] },
    ]);
    // A cell keeps its theme when the widget in it changes.
    expect((await rig.json("playlists", "cell", "Desk", "1", "2", "c")).pages[0].cells[1]).toEqual({ widgetId: "c", theme: "light" });
    for (const argv of [["1", "3", "a"], ["2", "1", "a"], ["1", "1", "empty", "--theme", "light"], ["1", "1", "a", "--theme", "blue"]]) {
      expect((await rig.dhub(["playlists", "cell", "Desk", ...argv])).code, argv.join(" ")).toBe(2);
    }
    expect((await rig.dhub(["playlists", "layout", "Desk", "1", "full"])).out).toContain("Dropped: Widget c");
    expect((await rig.json("playlists", "cell", "Desk", "1", "1", "empty")).pages[0].cells).toEqual([null]);
  });

  it("lets a widget called Empty go in a cell", async () => {
    const named = await rig.json("widgets", "create", "text", "--name", "Empty");
    await rig.json("playlists", "create", "Desk", "a");
    for (const ref of ["empty", named.id]) {
      expect((await rig.json("playlists", "cell", "Desk", "1", "1", ref)).pages[0].cells).toMatchObject([{ widgetId: named.id }]);
    }
    await rig.json("widgets", "delete", "Empty", "--yes");
    await rig.json("playlists", "add", "Desk", "a");
    expect((await rig.json("playlists", "cell", "Desk", "1", "1", "Empty")).pages[0].cells).toEqual([null]);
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
