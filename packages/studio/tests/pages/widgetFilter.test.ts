import { defaultWidget, type Library, type SavedWidget, type WidgetType } from "@display-hub/core";
import { describe, expect, it } from "vitest";
import { draftCopy, draftProblems } from "../../src/pages/widgets/draft.ts";
import { filterWidgets, groupByType, noFilter } from "../../src/pages/widgets/filter.ts";
import { deletionEffects, usedLine } from "../../src/pages/widgets/uses.ts";

const saved = (id: string, name: string, type: WidgetType): SavedWidget => ({ id, name, widget: defaultWidget(type) });
const cell = (widgetId: string) => ({ widgetId, theme: "dark" as const });
const device = (name: string, show: Library["devices"][number]["show"]): Library["devices"][number] => ({
  id: name, name, model: "cyd", host: "192.0.2.1", port: 7780, brightness: 128, show,
  panel: { w: 320, h: 240, round: false, mono: false },
});

const library: Library = {
  version: 2,
  widgets: [saved("d", "Today", "date"), saved("w", "Weather", "weather"), saved("c", "Kitchen Clock", "clock"), saved("t", "Note", "text")],
  playlists: [
    { id: "p", name: "Morning", pages: [
      { id: "1", layout: "full", seconds: 30, cells: [cell("c")] },
      { id: "2", layout: "columns", seconds: 30, cells: [cell("c"), cell("w")] },
    ] },
    { id: "q", name: "Clocks", pages: [{ id: "3", layout: "full", seconds: 30, cells: [cell("c")] }] },
  ],
  devices: [
    device("Desk", { kind: "playlist", id: "q" }),
    device("Hallway", { kind: "widget", id: "c", theme: "dark" }),
    device("Kitchen", { kind: "playlist", id: "p" }),
    device("Door", { kind: "widget", id: "t", theme: "light" }),
  ],
  settings: { location: null, units: "metric", hour24: true, timeZone: null },
};

const names = (filter: Partial<typeof noFilter>) => filterWidgets(library, { ...noFilter, ...filter }).map((w) => w.name);

describe("widget directory", () => {
  it("searches names without regard to case", () => {
    expect(names({ query: " cLOCK " })).toEqual(["Kitchen Clock"]);
  });

  it("filters by category", () => {
    expect(names({ type: "weather" })).toEqual(["Weather"]);
  });

  it("splits used from unused, counting pages and direct displays", () => {
    expect(names({ used: "used" })).toEqual(["Weather", "Kitchen Clock", "Note"]);
    expect(names({ used: "unused" })).toEqual(["Today"]);
  });

  it("groups in category order and leaves empty categories out", () => {
    expect(groupByType(library.widgets).map((g) => g.type)).toEqual(["clock", "weather", "text", "date"]);
  });

  it("says where a widget is used", () => {
    expect(usedLine({ playlists: [], devices: [] })).toBe("Not used");
    expect(usedLine({ playlists: [], devices: [library.devices[1]!] })).toBe("On Hallway");
  });

  it("names the playlists, pages and displays a deletion changes", () => {
    expect(deletionEffects(library, "c")).toEqual({
      playlists: [{ name: "Morning", pagesRemoved: 1 }, { name: "Clocks", pagesRemoved: 1 }],
      displays: ["Hallway", "Desk"],
    });
  });
});

describe("widget draft", () => {
  const original = library.widgets[1]!;

  it("refuses another widget's name but keeps its own", () => {
    expect(draftProblems({ ...original, name: "Note" }, ["Note"], "Weather").name).toBeDefined();
    expect(draftProblems(original, ["Weather"], "Weather")).toEqual({});
  });

  it("names a copy after the original unless it was renamed", () => {
    expect(draftCopy(original, original, "n", ["Weather"]).name).toBe("Weather copy");
    expect(draftCopy({ ...original, name: "Outside" }, original, "n", ["Weather"]).name).toBe("Outside");
  });
});
