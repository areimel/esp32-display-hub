import type { Canvas } from "@napi-rs/canvas";
import { defaultWidget, layoutIds, LAYOUTS, themeIds, type Panel, type Screen } from "@display-hub/core";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { contentBox, loadImages, monoPalettes, palettes, renderScreen, starterLibrary, widgets } from "../../src/render/index.ts";
import { full, IMAGES, STATES, WIDGETS } from "./cases.ts";
import { canvas, DATA, NOW, PANELS, render, SETTINGS } from "./harness.ts";

// renderScreen swallows widget errors by design, so a clean run means nothing was logged.
let errors: MockInstance;
beforeEach(() => { errors = vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { errors.mockRestore(); vi.unstubAllGlobals(); });

/** Pixels that differ from the background, split by inside and outside the content area. */
function ink(c: Canvas, panel: Panel, theme: Screen["theme"]) {
  const hex = (panel.mono ? monoPalettes : palettes)[theme].bg.slice(1);
  const full = hex.length === 3 ? [...hex].map((x) => x + x).join("") : hex;
  const bg = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  const data = c.getContext("2d").getImageData(0, 0, panel.w, panel.h).data;
  const area = contentBox(panel);
  let inside = 0;
  let outside = 0;
  const colours = new Set<number>();
  for (let y = 0; y < panel.h; y++) {
    for (let x = 0; x < panel.w; x++) {
      const i = (y * panel.w + x) * 4;
      colours.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
      if (bg.every((v, k) => Math.abs(data[i + k]! - v) <= 2)) continue;
      if (x >= area.x && x < area.x + area.w && y >= area.y && y < area.y + area.h) inside++;
      else outside++;
    }
  }
  return { inside, outside, colours: colours.size };
}

function check(screen: Screen, panel: Panel, extra: Partial<Parameters<typeof render>[0]> = {}): void {
  const result = ink(render({ screen, panel, images: IMAGES, ...extra }), panel, screen.theme);
  expect(result.inside, screen.name).toBeGreaterThan(50);
  expect(result.outside, screen.name).toBe(0);
  if (panel.mono) expect(result.colours).toBeLessThanOrEqual(2);
  expect(errors).not.toHaveBeenCalled();
}

describe.each(Object.entries(PANELS))("%s", (_name, panel) => {
  it("draws every starter screen", () => {
    for (const screen of starterLibrary().screens) check(screen, panel);
  });
  it("draws every widget in both themes", () => {
    for (const theme of themeIds) for (const [name, widget] of WIDGETS) check({ ...full(widget, theme), name }, panel);
  });
  it("draws every widget in the cells of every layout", () => {
    for (const layout of layoutIds) {
      for (let start = 0; start < WIDGETS.length; start += LAYOUTS[layout].cells) {
        const cells = Array.from({ length: LAYOUTS[layout].cells }, (_, i) => WIDGETS[(start + i) % WIDGETS.length]![1]);
        check({ id: "m", name: `${layout} ${start}`, layout, theme: "dark", cells }, panel);
      }
    }
  });
  it("draws the loading, missing, error and stale states", () => {
    for (const [name, data] of STATES) {
      for (const type of ["weather", "news"] as const) check({ ...full(defaultWidget(type)), name: `${name} ${type}` }, panel, { data });
    }
  });
});

describe("renderScreen", () => {
  it("copes with boxes down to the smallest panel", () => {
    for (const [w, h] of [[32, 32], [64, 40], [110, 60], [800, 60], [60, 480]] as const) {
      for (const [, widget] of WIDGETS) render({ screen: full(widget), panel: { w, h, round: false, mono: false }, images: IMAGES });
    }
    expect(errors).not.toHaveBeenCalled();
  });
  it("keeps the frame when a widget throws", () => {
    const panel = PANELS["320x240"]!;
    const target = canvas(panel.w, panel.h);
    const screen: Screen = { id: "e", name: "e", layout: "columns", theme: "dark", cells: [defaultWidget("date"), defaultWidget("clock")] };
    const registry = { ...widgets, date: () => { throw new Error("boom"); } };
    renderScreen(target.ctx, { screen, panel, settings: SETTINGS, data: DATA, now: NOW }, registry);
    expect(errors).toHaveBeenCalledOnce();
    expect(ink(target.canvas, panel, "dark").inside).toBeGreaterThan(1000);
  });
});

describe("loadImages", () => {
  it("decodes each data URL once and leaves broken ones out", async () => {
    const decode = vi.fn(async (blob: Blob) => {
      if (blob.size === 0) throw new Error("broken");
      return { width: 1, height: 1 } as ImageBitmap;
    });
    vi.stubGlobal("createImageBitmap", decode);
    const image = (src: string) => ({ ...defaultWidget("image"), src });
    const screen: Screen = { id: "i", name: "i", layout: "quarters", theme: "dark", cells: [image("data:image/png;base64,AAAA"), image("data:image/png;base64,"), null, defaultWidget("image")] };
    const cache = await loadImages(screen);
    await loadImages(screen, cache);
    expect(cache.size).toBe(1);
    expect(decode).toHaveBeenCalledTimes(3); // the broken one is retried
  });
});
