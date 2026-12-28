import { describe, expect, it } from "vitest";
import { copyName, copyWidget, deletionEffects, newWidget, sameValue, uniqueName, widgetProblems, widgetUses } from "../../src/model/draft.ts";
import { clockFaces, defaultWidget, defaultWidgetName, type SavedWidget } from "../../src/model/widget.ts";
import { deleteWidget } from "../../src/engine/edits.ts";
import { newPage, setPageCell } from "../../src/model/playlist.ts";
import { device, library, playlist } from "../engine/fakes.ts";

describe("widget drafts", () => {
  it("starts with the defaults, a free name and no problems", () => {
    const saved = newWidget("a", "clock", ["Digital clock"]);
    expect(saved).toEqual({ id: "a", name: "Digital clock 2", widget: defaultWidget("clock") });
    expect(widgetProblems(saved)).toEqual({});
  });
  it("names widgets from their options", () => {
    expect(clockFaces.map((face) => defaultWidgetName({ ...defaultWidget("clock"), face }))).toEqual([
      "Digital clock", "Analog clock", "Binary clock", "Word clock", "C-3551", "World Time v1", "World Time v2",
    ]);
    expect((["weather", "news", "date", "text", "image"] as const).map((type) => defaultWidgetName(defaultWidget(type))))
      .toEqual(["Weather", "Headlines", "Date", "Text", "Picture"]);
  });
  it("numbers taken names and stays within 60 characters", () => {
    expect(uniqueName("Text", ["Text", "Text 2"])).toBe("Text 3");
    expect(uniqueName("x".repeat(70), []).length).toBe(60);
    const copy = copyWidget({ ...newWidget("a", "date", []), name: "y".repeat(60) }, "b", []);
    expect(copy).toMatchObject({ id: "b", widget: { type: "date" } });
    expect(copy.name.length).toBe(60);
  });
  it("ignores case when a name is taken, and names copies", () => {
    expect(uniqueName("weather", ["Weather"])).toBe("weather 2");
    expect(copyName("Desk", ["desk COPY"])).toBe("Desk copy 2");
    expect(copyName("y".repeat(60), [])).toBe(`${"y".repeat(55)} copy`);
  });
  it("compares without caring about key order", () => {
    expect(sameValue({ a: 1, b: [null, 2] }, { b: [null, 2], a: 1 })).toBe(true);
    expect(sameValue(defaultWidget("date"), defaultWidget("text"))).toBe(false);
  });
  it("names problems in plain words by field", () => {
    const broken: SavedWidget = { id: "a", name: "  ", widget: { type: "news", feedUrl: "nope", count: 4 } };
    expect(widgetProblems(broken)).toEqual({
      name: "Give the widget a name.",
      "widget.feedUrl": "Enter a web address that starts with http:// or https://.",
    });
  });
  it("finds the pages and displays that use a widget", () => {
    const lib = library([device("d1"), device("d2", { show: { kind: "widget", id: "a", theme: "dark" } })]);
    const uses = widgetUses(lib, "a");
    expect(uses.playlists.map(({ playlist, pages }) => [playlist.id, pages])).toEqual([["p1", [0]], ["p2", [1]]]);
    expect(uses.devices.map((d) => d.id)).toEqual(["d2"]);
    expect(widgetUses(lib, "gone")).toEqual({ playlists: [], devices: [] });
  });
  it("says what deleting a widget will change, as the edit does it", () => {
    const show = (kind: "widget" | "playlist", id: string) => ({ show: { kind, id, theme: "dark" as const } });
    const start = library([device("d1", show("playlist", "only")), device("d2", show("widget", "a")), device("d3"), device("d4", show("playlist", "held"))]);
    const cell = (widgetId: string) => ({ widgetId, theme: "dark" as const });
    const shared = setPageCell(setPageCell(newPage("shared", "columns"), 0, cell("a")), 1, cell("b"));
    const mixed = playlist("p1", ["a", "b"]);
    const held = playlist("held", ["a"]);
    start.playlists = [
      { ...mixed, pages: [...mixed.pages, shared] },
      playlist("only", ["a"]),
      { ...held, pages: [...held.pages, newPage("blank")] }, // a blank page stays
      playlist("other", ["c"]),
    ];
    const effects = deletionEffects(start, "a");
    const after = deleteWidget(start, "a");
    const pagesLeft = (id: string) => after.playlists.find((p) => p.id === id)!.pages.length;
    expect(effects.playlists.map((e) => [e.playlist.id, e.pagesRemoved])).toEqual([["p1", 1], ["only", 1], ["held", 1]]);
    for (const { playlist: old, pagesRemoved } of effects.playlists) expect(pagesLeft(old.id)).toBe(old.pages.length - pagesRemoved);
    const blanked = after.devices.filter(({ show }) => !show || (show.kind === "playlist" && !pagesLeft(show.id)));
    expect(effects.devices.map((d) => d.id)).toEqual(blanked.map((d) => d.id));
    expect(effects.devices.map((d) => d.id)).toEqual(["d1", "d2"]);
    expect(deletionEffects(start, "gone")).toEqual({ playlists: [], devices: [] });
  });
});
