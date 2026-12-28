import { describe, expect, it } from "vitest";
import { defaultWidget, fillCell, layoutIds, LAYOUTS, newPage, setPageCell, widgetPages, type Page, type Panel, type Playlist } from "@display-hub/core";
import { cellNames } from "../../src/pages/playlists/cells.ts";
import { applyReturn, layoutWarning, loopLabel, repeatLine, updatePage } from "../../src/pages/playlists/editing.ts";
import { cellBoxes } from "../../src/render/layout.ts";

const panel = (w: number, h: number): Panel => ({ w, h, round: false, mono: false });
const names = (layout: Page["layout"], p: Panel) => cellNames(layout, cellBoxes(layout, p));
const saved = (id: string, name: string) => ({ id, name, widget: defaultWidget("date") });
const library = { widgets: [saved("a", "Date"), saved("b", "Headlines"), saved("c", "Weather")] };

describe("cell names", () => {
  it("names each cell by where it sits on a landscape panel", () => {
    const wide = panel(320, 240);
    expect(names("full", wide)).toEqual(["Whole page"]);
    expect(names("columns", wide)).toEqual(["Left", "Right"]);
    expect(names("rows", wide)).toEqual(["Top", "Bottom"]);
    expect(names("hero", wide)).toEqual(["Large", "Small top", "Small bottom"]);
    expect(names("quarters", wide)).toEqual(["Top left", "Top right", "Bottom left", "Bottom right"]);
  });

  it("follows the cells when a narrow panel stacks them", () => {
    const tall = panel(135, 240);
    expect(names("columns", tall)).toEqual(["Top", "Bottom"]);
    expect(names("quarters", tall)).toEqual(["First", "Second", "Third", "Fourth"]);
  });

  it("has one distinct name per cell", () => {
    for (const layout of layoutIds) {
      expect(new Set(names(layout, panel(240, 240))).size).toBe(LAYOUTS[layout].cells);
    }
  });
});

describe("placing a widget made for a playlist", () => {
  const playlist: Playlist = { id: "l", name: "L", pages: [newPage("one"), newPage("two", "columns")] };

  it("fills the cell that asked and leaves other pages alone", () => {
    const next = applyReturn(playlist, { kind: "cell", playlistId: "l", pageId: "two", cell: 1 }, "a", "unused");
    expect(next.pages[0]).toBe(playlist.pages[0]);
    expect(next.pages[1]!.cells).toEqual([null, { widgetId: "a", theme: "dark" }]);
  });

  it("appends a full page when it was asked for as a page", () => {
    const next = applyReturn(playlist, { kind: "page", playlistId: "l" }, "a", "three");
    expect(next.pages).toHaveLength(3);
    expect(next.pages[2]).toMatchObject({ id: "three", layout: "full", cells: [{ widgetId: "a", theme: "dark" }] });
  });

  it("changes nothing when the page is gone", () => {
    const next = applyReturn(playlist, { kind: "cell", playlistId: "l", pageId: "gone", cell: 0 }, "a", "unused");
    expect(next.pages).toEqual(playlist.pages);
  });

  it("changes only the named page", () => {
    const next = updatePage(playlist, "two", (page) => fillCell(page, 0, "a"));
    expect(next.pages[0]).toBe(playlist.pages[0]);
    expect(next.pages[1]!.cells[0]?.widgetId).toBe("a");
  });
});

describe("changing the layout", () => {
  const page: Page = {
    ...newPage("p", "quarters"),
    cells: [{ widgetId: "a", theme: "dark" }, null, { widgetId: "b", theme: "dark" }, { widgetId: "c", theme: "dark" }],
  };

  it("names the widgets that would be dropped", () => {
    expect(layoutWarning(library, page, "columns")).toBe("This layout has 2 cells. Headlines and Weather will be removed from the page.");
    expect(layoutWarning(library, page, "hero")).toBe("This layout has 3 cells. Weather will be removed from the page.");
    expect(layoutWarning(library, page, "full")).toBe("This layout has 1 cell. Headlines and Weather will be removed from the page.");
  });

  it("asks nothing when only empty cells go", () => {
    expect(layoutWarning(library, setPageCell(newPage("p", "quarters"), 0, { widgetId: "a", theme: "dark" }), "full")).toBeNull();
  });
});

describe("how often a playlist repeats", () => {
  let n = 0;
  const playlist = (...pages: Page[]): Playlist => ({ id: "l", name: "L", pages });
  const filled = (count: number) => widgetPages(Array<string>(count).fill("a"), () => `p${n++}`, 90);

  it("counts playable pages only", () => {
    expect(repeatLine(playlist(...filled(2), newPage("empty")))).toBe("Repeats every 3 min");
    expect(loopLabel(playlist(...filled(2)))).toBe("3 min");
    expect(repeatLine(playlist(...filled(1), newPage("empty")))).toBe("Stays on one page");
    expect(loopLabel(playlist(...filled(1)))).toBe("1 page");
    expect(repeatLine(playlist(newPage("empty")))).toBe("Nothing to show yet");
    expect(loopLabel(playlist())).toBe("Empty");
  });
});
