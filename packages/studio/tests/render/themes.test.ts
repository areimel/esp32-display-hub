import { defaultWidget, type Panel, type Scene, type ThemeId } from "@display-hub/core";
import { describe, expect, it } from "vitest";
import { cellBoxes, contentBox, gutterFor, monoPalettes, palettes, type Box } from "../../src/render/index.ts";
import { PANELS, render } from "./harness.ts";

const date = defaultWidget("date");
const scene = (layout: Scene["layout"], themes: (ThemeId | null)[]): Scene =>
  ({ layout, cells: themes.map((theme) => theme && { widget: date, theme }) });

/** Reads a pixel as `#rrggbb`. */
function pixels(picture: Scene, panel: Panel): (x: number, y: number) => string {
  const data = render({ scene: picture, panel }).getContext("2d").getImageData(0, 0, panel.w, panel.h).data;
  return (x, y) => `#${[0, 1, 2].map((k) => data[(y * panel.w + x) * 4 + k]!.toString(16).padStart(2, "0")).join("")}`;
}
const bg = (panel: Panel, theme: ThemeId) =>
  (panel.mono ? monoPalettes : palettes)[theme].bg.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3");
/** Just inside a box's corner: within the cell, clear of what the widget draws. */
const corner = (b: Box): [number, number] => [b.x + 1, b.y + 1];

describe.each(["320x240", "466round", "800x480mono", "170x320"])("mixed themes on %s", (name) => {
  const panel = PANELS[name]!;
  const [a, b] = cellBoxes("columns", panel) as [Box, Box];
  const area = contentBox(panel);
  const gap = gutterFor(area);
  const stacked = a.x === b.x;

  it("gives each cell its own background and draws no divider on the seam", () => {
    const at = pixels(scene("columns", ["dark", "light"]), panel);
    expect(at(...corner(a))).toBe(bg(panel, "dark"));
    expect(at(...corner(b))).toBe(bg(panel, "light"));
    // The whole gutter, along the whole content area: one colour, then the other.
    const seam = Math.floor(gap / 2) + (stacked ? a.y + a.h : a.x + a.w);
    const from = stacked ? a.y + a.h : a.x + a.w;
    const [start, end] = stacked ? [area.x, area.x + area.w] : [area.y, area.y + area.h];
    for (let across = from; across < from + gap; across++) {
      const expected = bg(panel, across < seam ? "dark" : "light");
      for (let along = start; along < end; along++) expect(at(...((stacked ? [along, across] : [across, along]) as [number, number]))).toBe(expected);
    }
  });
  it("gives what no cell claims the first filled cell's theme", () => {
    const at = pixels(scene("columns", ["light", "dark"]), panel);
    expect(at(0, 0)).toBe(bg(panel, "light"));
    const empty = pixels(scene("columns", [null, "light"]), panel);
    expect(empty(0, 0)).toBe(bg(panel, "light"));
    expect(empty(...corner(a))).toBe(bg(panel, "light"));
  });
});

describe("dividers", () => {
  const panel = PANELS["320x240"]!;
  const [main, top, bottom] = cellBoxes("hero", panel) as [Box, Box, Box];
  const gap = gutterFor(contentBox(panel));
  const line = Math.floor((gap - 1) / 2);

  it("stay between cells of one theme, and go where the theme changes", () => {
    const at = pixels(scene("hero", ["dark", "dark", "light"]), panel);
    const x = main.x + main.w + line;
    expect(at(x, Math.floor(top.h / 2))).toBe(palettes.dark.line);
    expect(at(x, bottom.y + Math.floor(bottom.h / 2))).not.toBe(palettes.dark.line);
    expect(at(top.x + Math.floor(top.w / 2), top.y + top.h + line)).not.toBe(palettes.dark.line);
  });
  it("use their own theme's colour", () => {
    const at = pixels(scene("hero", ["dark", "light", "light"]), panel);
    expect(at(top.x + Math.floor(top.w / 2), top.y + top.h + line)).toBe(palettes.light.line);
  });
});
