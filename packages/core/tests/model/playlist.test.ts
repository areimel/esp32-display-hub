import { describe, expect, it } from "vitest";
import { pageSchema, type Playlist } from "../../src/model/library.ts";
import {
  addPages, copyPlaylist, devicesPlaying, fillCell, formatDuration, isPlayable, loopSeconds, MAX_PAGES, moveItem, newPage, pageLabel, pageTheme,
  parseDuration, setPageCell, setPageLayout, showLabel, splitDuration, widgetPages,
} from "../../src/model/playlist.ts";
import { layoutIds } from "../../src/model/widget.ts";
import { device, library, playlist } from "../engine/fakes.ts";

const list: Playlist = playlist("p", ["a", "b"], 30);
const cell = (widgetId: string, theme: "dark" | "light" = "dark") => ({ widgetId, theme });
const counter = () => { let n = 0; return () => `id${n++}`; };

describe("playlist logic", () => {
  it("moves an item and leaves the source alone", () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 2, 0)).toEqual([3, 1, 2]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });
  it("words durations", () => {
    expect([45, 60, 90, 7500].map(formatDuration)).toEqual(["45 s", "1 min", "1 min 30 s", "2 h 5 min"]);
    expect(formatDuration(0)).toBe("0 s");
  });
  it("splits and parses custom times within limits", () => {
    expect(splitDuration(120)).toEqual({ value: 2, unit: "minutes" });
    expect(splitDuration(90)).toEqual({ value: 90, unit: "seconds" });
    expect(parseDuration("2", "seconds")).toBe(5);
    expect(parseDuration("1.5", "minutes")).toBe(90);
    expect(parseDuration("", "seconds")).toBeNull();
  });
  it("adds, totals and copies", () => {
    const more = addPages(list, widgetPages(["c"], counter(), 60));
    expect(more.pages.at(-1)).toEqual({ id: "id0", layout: "full", seconds: 60, cells: [cell("c")] });
    expect(loopSeconds(more)).toBe(120);
    expect(loopSeconds(addPages(list, [newPage("x")]))).toBe(60); // an empty page is skipped
    expect(copyPlaylist(list, "P copy", counter())).toMatchObject({ id: "id0", name: "P copy", pages: [{ id: "id1" }, { id: "id2" }] });
    expect(list.pages.map((p) => p.id)).toEqual(["p-a", "p-b"]);
    expect(addPages(list, widgetPages(Array(200).fill("a"), counter())).pages).toHaveLength(MAX_PAGES);
  });
});

describe("page logic", () => {
  it("starts empty in any layout", () => {
    for (const layout of layoutIds) expect(pageSchema.safeParse(newPage("x", layout)).success).toBe(true);
    expect(newPage("x")).toEqual({ id: "x", layout: "full", seconds: 30, cells: [null] });
    expect(isPlayable(newPage("x", "hero"))).toBe(false);
    expect(pageSchema.safeParse({ ...newPage("x"), layout: "rows" }).success).toBe(false);
  });
  it("sets cells, and keeps their order in another layout", () => {
    const page = setPageCell(setPageCell(newPage("x", "hero"), 0, cell("a")), 2, cell("b", "light"));
    expect(page.cells).toEqual([cell("a"), null, cell("b", "light")]);
    expect(setPageLayout(page, "quarters").cells).toEqual([cell("a"), null, cell("b", "light"), null]);
    expect(setPageLayout(page, "columns")).toMatchObject({ layout: "columns", cells: [cell("a"), null] });
    expect(setPageCell(page, 9, cell("c"))).toEqual(page);
  });
  it("takes its theme from the first filled cell", () => {
    expect(pageTheme(newPage("x"))).toBe("dark");
    expect(pageTheme(setPageCell(newPage("x", "rows"), 1, cell("a", "light")))).toBe("light");
  });
  it("fills a cell with its own theme, the page's, or the one given", () => {
    const page = setPageCell(newPage("x", "hero"), 1, cell("a", "light"));
    expect(fillCell(page, 0, "b").cells[0]).toEqual(cell("b", "light"));
    expect(fillCell(setPageCell(page, 2, cell("c")), 2, "b").cells[2]).toEqual(cell("b"));
    expect(fillCell(page, 1, "b", "dark").cells[1]).toEqual(cell("b"));
    expect(fillCell(newPage("y"), 0, "b").cells[0]).toEqual(cell("b"));
  });
  it("labels pages and what a display shows", () => {
    const lib = library();
    const one = setPageCell(newPage("x", "rows"), 1, cell("a"));
    expect(pageLabel(lib, newPage("x"))).toBe("Empty page");
    expect(pageLabel(lib, one)).toBe("Widget a");
    expect(pageLabel(lib, setPageCell(one, 0, cell("b")))).toBe("2 widgets");
    expect(showLabel(lib, { kind: "playlist", id: "p1" })).toBe("List p1");
    expect(showLabel(lib, { kind: "widget", id: "b", theme: "dark" })).toBe("Widget b");
    expect(showLabel(lib, { kind: "widget", id: "gone", theme: "dark" })).toBeNull();
    expect(showLabel(lib, null)).toBeNull();
  });
  it("finds the displays playing a playlist", () => {
    const devices = [device("d1"), device("d2", { show: { kind: "widget", id: "p1", theme: "dark" } }), device("d3", { show: null })];
    expect(devicesPlaying(devices, "p1").map((d) => d.id)).toEqual(["d1"]);
  });
});
