import { describe, expect, it } from "vitest";
import { copyWidget, newWidget, sameValue, uniqueName, widgetProblems, widgetUses } from "../../src/model/draft.ts";
import { clockFaces, defaultWidget, defaultWidgetName, type SavedWidget } from "../../src/model/widget.ts";
import { device, library } from "../engine/fakes.ts";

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
});
