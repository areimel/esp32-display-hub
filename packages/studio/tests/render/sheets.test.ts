// Dev script: writes contact sheets for eyeballing. Runs only when SHEETS names an output folder.
import { mkdirSync, writeFileSync } from "node:fs";
import { createCanvas, type Canvas } from "@napi-rs/canvas";
import { defaultWidget, type Panel } from "@display-hub/core";
import { describe, it } from "vitest";
import { starterLibrary } from "../../src/render/index.ts";
import { full, IMAGES, STATES, WIDGETS, weatherWith } from "./cases.ts";
import { PANELS, render } from "./harness.ts";

const out = process.env.SHEETS;
const scale = Number(process.env.ZOOM ?? 1);

/** Tiles in a grid, each labelled, on mid grey so panel edges show. */
function sheet(name: string, tiles: [string, Canvas, Panel][], columns: number): void {
  const cw = Math.max(...tiles.map((t) => t[1].width));
  const ch = Math.max(...tiles.map((t) => t[1].height)) + 16;
  const all = createCanvas((cw + 8) * columns * scale, (ch + 8) * Math.ceil(tiles.length / columns) * scale);
  const g = all.getContext("2d");
  g.scale(scale, scale);
  g.fillStyle = "#777";
  g.fillRect(0, 0, all.width, all.height);
  g.imageSmoothingEnabled = false;
  tiles.forEach(([label, c, panel], i) => {
    const x = (i % columns) * (cw + 8) + 4;
    const y = Math.floor(i / columns) * (ch + 8) + 4;
    g.fillStyle = "#000";
    g.font = "12px sans-serif";
    g.fillText(label, x, y + 11);
    g.save();
    if (panel.round) {
      g.beginPath();
      g.arc(x + c.width / 2, y + 16 + c.height / 2, c.width / 2, 0, Math.PI * 2);
      g.clip();
    }
    g.drawImage(c, x, y + 16);
    g.restore();
  });
  writeFileSync(`${out}/${name}.png`, all.toBuffer("image/png"));
}

describe.runIf(out)("contact sheets", () => {
  it("writes them", () => {
    mkdirSync(out!, { recursive: true });
    for (const [name, panel] of Object.entries(PANELS)) {
      const screens = starterLibrary().screens.map((s) => [s.name, render({ screen: s, panel }), panel] as [string, Canvas, Panel]);
      const widgets = WIDGETS.map(([label, w]) => [label, render({ screen: full(w), panel, images: IMAGES }), panel] as [string, Canvas, Panel]);
      const columns = panel.w > 600 ? 2 : 4;
      sheet(`screens-${name}`, screens, columns);
      sheet(`widgets-${name}`, widgets, panel.w > 600 ? 3 : 4);
    }
    const small = PANELS["320x240"]!;
    const states = STATES.flatMap(([label, data]) =>
      [defaultWidget("weather"), defaultWidget("news")].map((w) => [`${label} ${w.type}`, render({ screen: full(w), panel: small, data }), small] as [string, Canvas, Panel]),
    );
    sheet("states", states, 4);
    const codes = [0, 2, 3, 45, 51, 63, 73, 80, 95, 200];
    const panel: Panel = { w: 160, h: 120, round: false, mono: false };
    const icons = [true, false].flatMap((day) => codes.map((code) => [`${code} ${day ? "day" : "night"}`, render({ screen: full({ ...defaultWidget("weather"), detail: "simple" }), panel, data: weatherWith(code, day) }), panel] as [string, Canvas, Panel]));
    sheet("icons", icons, 5);
    const quarters = (p: Panel, theme: "dark" | "light") => render({ screen: { id: "q", name: "q", layout: "quarters", theme, cells: [WIDGETS[1]![1], WIDGETS[4]![1], WIDGETS[5]![1], WIDGETS[7]![1]] }, panel: p });
    const hero = (p: Panel, theme: "dark" | "light") => render({ screen: { id: "h", name: "h", layout: "hero", theme, cells: [WIDGETS[3]![1], WIDGETS[2]![1], WIDGETS[4]![1]] }, panel: p });
    const tiny = [[110, 60], [89, 66], [64, 40], [200, 60]].flatMap(([w, h]) => {
      const p: Panel = { w: w!, h: h!, round: false, mono: false };
      return WIDGETS.map(([label, widget]) => [`${label} ${w}x${h}`, render({ screen: full(widget), panel: p, images: IMAGES }), p] as [string, Canvas, Panel]);
    });
    sheet("tiny", tiny, WIDGETS.length / 2);
    sheet("mixed", Object.entries(PANELS).flatMap(([n, p]) => (["dark", "light"] as const).flatMap((t) => [[`${n} ${t} quarters`, quarters(p, t), p], [`${n} ${t} hero`, hero(p, t), p]] as [string, Canvas, Panel][])).filter((t) => t[2].w < 600), 4);
  }, 120_000);
});
