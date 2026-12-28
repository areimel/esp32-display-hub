import { createCanvas } from "@napi-rs/canvas";
import { defaultWidget, type Scene, type ThemeId, type Widget, type Loaded, type NewsFeed, type WidgetData, type WeatherNow } from "@display-hub/core";
import type { DrawEnv } from "../../src/render/index.ts";
import { DATA, FEED, NOW } from "./harness.ts";

/** A scene of one theme. */
export const uniform = (layout: Scene["layout"], widgets: (Widget | null)[], theme: ThemeId = "dark"): Scene =>
  ({ layout, cells: widgets.map((widget) => widget && { widget, theme }) });
export const full = (widget: Widget, theme: ThemeId = "dark"): Scene => uniform("full", [widget], theme);

export function picture(): { src: string; images: DrawEnv["images"] } {
  const c = createCanvas(160, 100);
  const g = c.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, 100);
  sky.addColorStop(0, "#2a4d8f");
  sky.addColorStop(1, "#f2b366");
  g.fillStyle = sky;
  g.fillRect(0, 0, 160, 100);
  g.fillStyle = "#1d2b24";
  g.beginPath();
  g.moveTo(0, 100); g.lineTo(55, 40); g.lineTo(90, 75); g.lineTo(120, 55); g.lineTo(160, 100);
  g.fill();
  const src = "data:image/png;base64,x";
  return { src, images: new Map([[src, c as unknown as CanvasImageSource & { width: number; height: number }]]) };
}

const art = picture();
export const IMAGES = art.images;

export const WIDGETS: [string, Widget][] = [
  ["digital", defaultWidget("clock")],
  ["analog", { ...defaultWidget("clock"), face: "analog" }],
  ["binary", { ...defaultWidget("clock"), face: "binary" }],
  ["word", { ...defaultWidget("clock"), face: "word" }],
  ["c3551", { ...defaultWidget("clock"), face: "c3551" }],
  ["date", defaultWidget("date")],
  ["weather", defaultWidget("weather")],
  ["weather-simple", { ...defaultWidget("weather"), detail: "simple" }],
  ["news", defaultWidget("news")],
  ["text", { ...defaultWidget("text"), text: "Stand-up at 10.\nBring coffee and good questions." }],
  ["image", { ...defaultWidget("image"), src: art.src }],
  ["image-contain", { ...defaultWidget("image"), src: art.src, fit: "contain" }],
  ["no-image", defaultWidget("image")],
  ["c3299", { ...defaultWidget("clock"), face: "c3299" }],
  ["c3299-world", { ...defaultWidget("clock"), face: "c3299", worldTime: true }],
  ["c3437", { ...defaultWidget("clock"), face: "c3437" }],
  ["c3437-world", { ...defaultWidget("clock"), face: "c3437", worldTime: true }],
];

const stale = (v: Loaded<NewsFeed>): Loaded<NewsFeed> => ({ state: "error", message: "offline", value: v.state === "ok" ? v.value : undefined });

const value = (DATA.weather as { value: WeatherNow }).value;
export const STATES: [string, WidgetData][] = [
  ["no location", { weather: null, news: {} }],
  ["loading", { weather: { state: "loading" }, news: {} }],
  ["error", { weather: { state: "error", message: "offline" }, news: {} }],
  ["news error", { weather: null, news: { [FEED]: { state: "error", message: "offline" } } }],
  ["stale", { weather: { state: "error", message: "offline", value }, news: Object.fromEntries(Object.entries(DATA.news).map(([k, v]) => [k, stale(v)])) }],
];

export const weatherWith = (code: number, isDay = true): WidgetData => ({ ...DATA, weather: { state: "ok", value: { ...value, code, isDay, fetchedAt: NOW } } });
