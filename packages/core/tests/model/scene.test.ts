import { describe, expect, it } from "vitest";
import type { Page } from "../../src/model/library.ts";
import { newPage, setPageCell } from "../../src/model/playlist.ts";
import { pageScene, sceneParts, sceneSchema, shownScene, widgetScene } from "../../src/model/scene.ts";
import { defaultWidget } from "../../src/model/widget.ts";
import { device, library, widget } from "../engine/fakes.ts";

const lib = library();
const text = (id: string) => lib.widgets.find((w) => w.id === id)!.widget;

describe("scenes", () => {
  it("resolves a page's widgets, leaving a missing one empty", () => {
    const page: Page = {
      id: "x", layout: "hero", seconds: 30,
      cells: [{ widgetId: "a", theme: "light" }, null, { widgetId: "gone", theme: "dark" }],
    };
    const scene = pageScene(lib, page);
    expect(scene).toEqual({ layout: "hero", cells: [{ widget: text("a"), theme: "light" }, null, null] });
    expect(sceneSchema.parse(scene)).toEqual(scene);
    expect(sceneSchema.safeParse({ ...scene, layout: "full" }).success).toBe(false);
  });

  it("lists parts that stay the same when an unrelated edit is made", () => {
    const page = lib.playlists[0]!.pages[0]!;
    const parts = sceneParts(pageScene(lib, page));
    expect(parts).toEqual(["full", text("a"), "dark"]);
    const edited = { ...lib, widgets: lib.widgets.map((w) => (w.id === "b" ? widget("b", "Other") : w)) };
    sceneParts(pageScene(edited, { ...page })).forEach((part, i) => expect(part).toBe(parts[i]));
    expect(sceneParts({ layout: "columns", cells: [null, null] })).toHaveLength(5);
    expect(sceneParts(null)).toEqual([]);
  });

  it("finds what a display shows", () => {
    const d = device("d1");
    const [first, second] = lib.playlists[0]!.pages.map((page) => pageScene(lib, page));
    expect(shownScene(lib, d)).toEqual(first);
    expect(shownScene(lib, d, { pageId: "p1-b", pageIndex: 0 })).toEqual(second);
    expect(shownScene(lib, d, { pageId: null, pageIndex: 1 })).toEqual(second);
    expect(shownScene(lib, d, { pageId: "gone", pageIndex: 9 })).toEqual(first);
    expect(shownScene(lib, device("d1", { show: { kind: "widget", id: "c", theme: "light" } }))).toEqual(widgetScene(text("c"), "light"));
    expect(shownScene(lib, device("d1", { show: { kind: "widget", id: "gone", theme: "light" } }))).toBeNull();
    expect(shownScene(lib, device("d1", { show: { kind: "playlist", id: "gone" } }))).toBeNull();
    expect(shownScene(lib, device("d1", { show: null }))).toBeNull();
  });

  it("skips empty pages, as the player does", () => {
    const filled = setPageCell(newPage("y"), 0, { widgetId: "a", theme: "dark" });
    const withPages = (...pages: Page[]) => ({ ...lib, playlists: [{ id: "p1", name: "P", pages }] });
    expect(shownScene(withPages(newPage("x"), filled), device("d1"), { pageId: null, pageIndex: 0 })).toEqual(widgetScene(text("a"), "dark"));
    expect(shownScene(withPages(newPage("x")), device("d1"))).toBeNull();
  });

  it("makes a full scene of one widget", () => {
    const date = defaultWidget("date");
    expect(widgetScene(date, "light")).toEqual({ layout: "full", cells: [{ widget: date, theme: "light" }] });
  });
});
