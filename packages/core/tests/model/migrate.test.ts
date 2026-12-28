import { describe, expect, it } from "vitest";
import { librarySchema, type Library } from "../../src/model/library.ts";
import { migrateLibrary } from "../../src/model/migrate.ts";
import { pageScene } from "../../src/model/scene.ts";
import { defaultWidget, type ClockFace, type LayoutId, type ThemeId, type Widget } from "../../src/model/widget.ts";

interface Screen { id: string; name: string; layout: LayoutId; theme: ThemeId; cells: (Widget | null)[] }
const clock = (face: ClockFace): Widget => ({ ...defaultWidget("clock"), face });
const weather = defaultWidget("weather");
const news = defaultWidget("news");
const screen = (id: string, name: string, layout: LayoutId, cells: Screen["cells"], theme: ThemeId = "dark"): Screen =>
  ({ id, name, layout, theme, cells });
const playlist = (id: string, name: string, screenIds: string[]) =>
  ({ id, name, items: screenIds.map((screenId) => ({ id: `${id}-${screenId}`, screenId, seconds: 60 })) });
const device = (id: string, playlistId: string | null) => ({
  id, name: id, model: "fake", host: `${id}.local`, port: 7780, panel: { w: 240, h: 240, round: true, mono: false }, brightness: 77, playlistId,
});
const settings = { location: { name: "Exampleton", lat: 1, lon: 2 }, units: "metric", hour24: true, timeZone: null };

/** The starter library as version 1 saved it. */
const starter = () => ({
  version: 1,
  screens: [
    screen("digital-clock", "Digital clock", "full", [clock("digital")]),
    screen("analog-clock", "Analog clock", "full", [clock("analog")]),
    screen("binary-clock", "Binary clock", "full", [clock("binary")]),
    screen("word-clock", "Word clock", "full", [clock("word")]),
    screen("c3551-clock", "C-3551", "full", [clock("c3551")]),
    screen("c3299-clock", "World Time v1", "full", [clock("c3299")]),
    screen("c3437-clock", "World Time v2", "full", [clock("c3437")]),
    screen("weather", "Weather", "full", [weather]),
    screen("headlines", "Headlines", "full", [news]),
    screen("morning", "Morning", "hero", [clock("digital"), { ...defaultWidget("weather"), detail: "simple" }, news]),
    screen("desk", "Desk", "columns", [clock("digital"), weather]),
  ],
  playlists: [
    playlist("clocks", "Clocks", ["digital-clock", "analog-clock", "binary-clock", "word-clock", "c3551-clock", "c3299-clock", "c3437-clock"]),
    playlist("morning-routine", "Morning", ["morning", "weather", "headlines"]),
  ],
  devices: [device("d1", "clocks"), device("d2", null)],
  settings,
});
const doc = (screens: Screen[], playlists: ReturnType<typeof playlist>[] = []) =>
  ({ version: 1, screens, playlists, devices: [], settings });
/** Migrates and checks that the result is a valid version 2 document that loses nothing when parsed. */
function migrated(raw: unknown): Library {
  const result = migrateLibrary(raw);
  expect(librarySchema.parse(result)).toEqual(result);
  return result as Library;
}

describe("migrating a version 1 library", () => {
  it("turns the starter's screens into widgets and pages", () => {
    const library = migrated(starter());
    expect(library.widgets.map((w) => [w.id, w.name])).toEqual([
      ["digital-clock", "Digital clock"], ["analog-clock", "Analog clock"], ["binary-clock", "Binary clock"],
      ["word-clock", "Word clock"], ["c3551-clock", "C-3551"], ["c3299-clock", "World Time v1"],
      ["c3437-clock", "World Time v2"], ["weather", "Weather"], ["headlines", "Headlines"], ["morning-2", "Weather 2"],
    ]);
    expect(library.playlists.map((p) => [p.id, p.name, p.pages.length])).toEqual([
      ["clocks", "Clocks", 7], ["morning-routine", "Morning", 3], ["desk", "Desk", 1],
    ]);
    expect(library.playlists[1]?.pages[0]).toEqual({
      id: "morning-routine-morning", layout: "hero", seconds: 60,
      cells: [{ widgetId: "digital-clock", theme: "dark" }, { widgetId: "morning-2", theme: "dark" }, { widgetId: "headlines", theme: "dark" }],
    });
    expect(library.playlists[2]?.pages[0]).toMatchObject({ id: "desk-page", seconds: 30 });
  });

  it("keeps every picture as it was", () => {
    const old = starter();
    const light = screen("light", "Light", "rows", [null, weather], "light");
    old.screens.push(light);
    old.playlists[0]!.items.push({ id: "x", screenId: "light", seconds: 5 });
    const library = migrated(old);
    const pictures = old.playlists.map((p) => p.items.map((item) => old.screens.find((s) => s.id === item.screenId)!));
    pictures.push([old.screens.find((s) => s.id === "desk")!]);
    library.playlists.forEach((p, i) => {
      expect(p.pages.map((page) => pageScene(library, page))).toEqual(
        pictures[i]!.map(({ layout, theme, cells }) => ({ layout, cells: cells.map((widget) => widget && { widget, theme }) })),
      );
    });
    expect(library.playlists[0]?.pages.at(-1)?.cells).toEqual([null, { widgetId: "weather", theme: "light" }]);
  });

  it("carries displays and settings over", () => {
    const library = migrated(starter());
    const { playlistId: _, ...rest } = device("d1", "clocks");
    expect(library.devices[0]).toEqual({ ...rest, show: { kind: "playlist", id: "clocks" } });
    expect(library.devices[1]?.show).toBeNull();
    expect(library.settings).toEqual(settings);
  });

  it("drops items whose screen is missing, and unused empty screens", () => {
    const list = { ...playlist("p", "P", ["gone", "blank"]) };
    const library = migrated(doc([screen("blank", "Blank", "columns", [null, null]), screen("spare", "Spare", "rows", [null, null])], [list]));
    expect(library.widgets).toEqual([]);
    expect(library.playlists).toEqual([{ id: "p", name: "P", pages: [{ id: "p-blank", layout: "columns", seconds: 60, cells: [null, null] }] }]);
  });

  it("shares equal widgets whatever their key order, and keeps ids and names unique", () => {
    const { type, ...options } = defaultWidget("weather");
    const shuffled = { ...options, type } as Widget;
    const library = migrated(doc([
      screen("a", "Clocks", "columns", [defaultWidget("date"), shuffled]),
      screen("a-1", "Date", "full", [clock("word")]),
      screen("w", "Outside", "full", [weather]),
      screen("w2", "Outside", "full", [{ type: "weather", detail: "simple" }]),
    ], [playlist("a", "Clocks", ["w"])]));
    expect(library.widgets.map((w) => [w.id, w.name])).toEqual([["a-1", "Date"], ["w", "Outside"], ["w2", "Outside 2"], ["a-1-2", "Date 2"]]);
    expect(library.playlists[1]).toEqual({
      id: "a-playlist", name: "Clocks 2",
      pages: [{ id: "a-page", layout: "columns", seconds: 30, cells: [{ widgetId: "a-1-2", theme: "dark" }, { widgetId: "w", theme: "dark" }] }],
    });
  });

  it("returns anything else as it is", () => {
    const current = migrated(starter());
    const broken = { ...starter(), screens: [{ id: "a" }] };
    for (const raw of [current, null, undefined, "text", { version: 7 }, broken]) expect(migrateLibrary(raw)).toBe(raw);
  });
});
