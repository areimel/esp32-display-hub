import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { createCanvas, GlobalFonts, type Canvas } from "@napi-rs/canvas";
import type { Panel, Screen, Settings, WidgetData } from "@display-hub/core";
import { settingsSchema } from "@display-hub/core";
import { renderScreen, type Ctx, type DrawEnv } from "../../src/render/index.ts";

const require = createRequire(import.meta.url);
const WEIGHTS = [400, 500, 600, 700];
for (const family of ["barlow", "barlow-condensed"]) {
  const dir = join(dirname(require.resolve(`@fontsource/${family}/package.json`)), "files");
  const name = family === "barlow" ? "Barlow" : "Barlow Condensed";
  // Skia does not pick weights among same-named files, so each weight gets its own alias.
  for (const w of WEIGHTS) GlobalFonts.registerFromPath(join(dir, `${family}-latin-${w}-normal.woff2`), `${name} ${w}w`);
}

/** A canvas whose context maps `600 20px "Barlow"` onto the per-weight alias, as a browser would pick it. */
export function canvas(w: number, h: number): { canvas: Canvas; ctx: Ctx } {
  const target = createCanvas(w, h);
  const ctx = target.getContext("2d");
  let proto: object | null = Object.getPrototypeOf(ctx) as object;
  while (proto && !Object.getOwnPropertyDescriptor(proto, "font")) proto = Object.getPrototypeOf(proto) as object | null;
  const font = Object.getOwnPropertyDescriptor(proto!, "font")!;
  Object.defineProperty(ctx, "font", {
    get: () => font.get!.call(ctx) as string,
    set: (value: string) => font.set!.call(ctx, value.replace(/^(\d+) (\S+) "([^"]+)"/, '$2 "$3 $1w"')),
  });
  return { canvas: target, ctx: ctx as unknown as Ctx };
}

export const PANELS: Record<string, Panel> = {
  "320x240": { w: 320, h: 240, round: false, mono: false },
  "240x135": { w: 240, h: 135, round: false, mono: false },
  "240x240": { w: 240, h: 240, round: false, mono: false },
  "320x170": { w: 320, h: 170, round: false, mono: false },
  "466round": { w: 466, h: 466, round: true, mono: false },
  "800x480mono": { w: 800, h: 480, round: false, mono: true },
  "170x320": { w: 170, h: 320, round: false, mono: false },
};

export const NOW = Date.UTC(2026, 11, 23, 15, 38);
export const FEED = "https://feeds.bbci.co.uk/news/world/rss.xml";
export const SETTINGS: Settings = settingsSchema.parse({ timeZone: "America/New_York" });

const titles = [
  "Global leaders agree on new ocean protection treaty after marathon talks",
  "Markets rally as inflation cools for a third month",
  "Astronomers spot water vapour around a distant rocky planet",
  "Night trains return to European routes",
  "City opens longest car-free bridge",
  "Storm system expected to bring snow to the north this weekend",
];

export const DATA: WidgetData = {
  weather: {
    state: "ok",
    value: { place: "Columbus, Ohio", temp: 72.4, high: 78, low: 61, humidity: 45, wind: 8, code: 2, units: "imperial", isDay: true, fetchedAt: NOW },
  },
  news: { [FEED]: { state: "ok", value: { title: "BBC News - World", items: titles.map((title) => ({ title, publishedAt: NOW })), fetchedAt: NOW } } },
};

export interface Shot { screen: Screen; panel: Panel; data?: WidgetData; settings?: Settings; now?: number; images?: DrawEnv["images"] }

export function render({ screen, panel, data = DATA, settings = SETTINGS, now = NOW, images }: Shot): Canvas {
  const target = canvas(panel.w, panel.h);
  renderScreen(target.ctx, { screen, panel, settings, data, now, images });
  return target.canvas;
}
