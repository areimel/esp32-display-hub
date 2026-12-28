import { layoutIds, LAYOUTS, librarySchema, migrateLibrary, pageScene, settingsSchema } from "@display-hub/core";
import { describe, expect, it } from "vitest";
import { cellBoxes, contentBox, displayHour, loadRenderFonts, phrase, starterLibrary, zonedTime } from "../../src/render/index.ts";
import { clockText, dateTexts } from "../../src/render/time.ts";
import { PANELS } from "./harness.ts";
import { starterV1 } from "./starterV1.ts";

describe("word clock", () => {
  it.each([
    [10, 0, "IT IS TEN OCLOCK"],
    [10, 2, "IT IS TEN OCLOCK"],
    [10, 3, "IT IS FIVE PAST TEN"],
    [10, 15, "IT IS A QUARTER PAST TEN"],
    [10, 25, "IT IS TWENTY FIVE PAST TEN"],
    [10, 30, "IT IS HALF PAST TEN"],
    [10, 38, "IT IS TWENTY TO ELEVEN"],
    [11, 45, "IT IS A QUARTER TO TWELVE"],
    [23, 58, "IT IS TWELVE OCLOCK"],
    [0, 35, "IT IS TWENTY FIVE TO ONE"],
  ])("%i:%i reads %s", (h, m, words) => expect(phrase(h, m)).toBe(words));
});

describe("time", () => {
  it("shows 12 and 24 hour forms", () => {
    expect([0, 12, 13].map((h) => displayHour(h, false))).toEqual([12, 12, 1]);
    expect([0, 13].map((h) => displayHour(h, true))).toEqual([0, 13]);
    const t = { year: 2026, month: 11, day: 23, weekday: 3, hour: 0, minute: 5, second: 0, dst: false };
    expect(clockText(t, false)).toEqual({ hours: "12", minutes: "05", suffix: "AM" });
    expect(clockText(t, true)).toEqual({ hours: "00", minutes: "05", suffix: "" });
    expect(dateTexts(t)[0]).toBe("WEDNESDAY, DECEMBER 23");
  });
  it("follows the chosen zone and survives an unknown one", () => {
    const now = Date.UTC(2026, 11, 23, 2, 30);
    const at = (timeZone: string | null) => zonedTime(now, settingsSchema.parse({ timeZone }));
    expect(at("America/New_York")).toMatchObject({ day: 22, weekday: 2, hour: 21, minute: 30 });
    expect(at("Asia/Kolkata")).toMatchObject({ day: 23, hour: 8, minute: 0 });
    expect(at("Not/AZone").minute).toBeTypeOf("number");
  });
  it("skips font loading outside a page", async () => {
    await expect(loadRenderFonts()).resolves.toBeUndefined();
  });
});

describe("cellBoxes", () => {
  it.each(Object.entries(PANELS))("fits every layout inside %s without overlap", (_name, panel) => {
    const area = contentBox(panel);
    for (const layout of layoutIds) {
      const boxes = cellBoxes(layout, panel);
      expect(boxes).toHaveLength(LAYOUTS[layout].cells);
      for (const [i, a] of boxes.entries()) {
        expect(Object.values(a).every(Number.isInteger)).toBe(true);
        expect(a.x >= area.x && a.y >= area.y && a.x + a.w <= area.x + area.w && a.y + a.h <= area.y + area.h).toBe(true);
        for (const b of boxes.slice(i + 1)) {
          expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
        }
      }
    }
  });
  it("keeps round panels inside the inscribed square", () => {
    expect(contentBox(PANELS["466round"]!)).toEqual({ x: 68, y: 68, w: 329, h: 329 });
  });
  it("arranges by shape", () => {
    const [left, right] = cellBoxes("columns", PANELS["320x240"]!);
    expect(left!.y).toBe(right!.y);
    const [top, bottom] = cellBoxes("columns", PANELS["170x320"]!);
    expect(top!.x).toBe(bottom!.x);
    const [main, a, b] = cellBoxes("hero", PANELS["320x240"]!);
    expect(main!.h).toBe(240);
    expect(a!.x).toBe(b!.x);
    const [over, c, d] = cellBoxes("hero", PANELS["240x240"]!);
    expect(over!.w).toBe(240);
    expect(c!.y).toBe(d!.y);
    expect(new Set(cellBoxes("quarters", PANELS["170x320"]!).map((x) => x.x)).size).toBe(1);
  });
});

describe("starterLibrary", () => {
  it("is valid and its pages name real widgets", () => {
    const library = librarySchema.parse(starterLibrary());
    const ids = new Set(library.widgets.map((w) => w.id));
    const cells = library.playlists.flatMap((p) => p.pages).flatMap((page) => page.cells);
    expect(library.playlists.map((p) => p.name)).toEqual(["Clocks", "Morning", "Desk"]);
    expect(cells.every((cell) => cell && ids.has(cell.widgetId))).toBe(true);
    expect(ids.size).toBe(library.widgets.length);
  });
  it("is what migrating the version 1 starter gives", () => {
    expect(starterLibrary()).toEqual(librarySchema.parse(migrateLibrary(starterV1())));
  });
  it("shows the same pictures as the version 1 starter", () => {
    const library = starterLibrary();
    const { screens, playlists } = starterV1();
    const before = (id: string) => {
      const { layout, theme, cells } = screens.find((s) => s.id === id)!;
      return { layout, cells: cells.map((widget) => ({ widget, theme })) };
    };
    const pictures = [...playlists.map((p) => p.items.map((item) => before(item.screenId))), [before("desk")]];
    expect(library.playlists.map((p) => p.pages.map((page) => pageScene(library, page)))).toEqual(pictures);
  });
});
