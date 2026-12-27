import { z } from "zod";
import { citySlots } from "./cities.ts";

/** Layouts split a screen into cells; the number of cells is fixed per layout. */
export const LAYOUTS = {
  full: { label: "Full", cells: 1 },
  columns: { label: "Two columns", cells: 2 },
  rows: { label: "Two rows", cells: 2 },
  hero: { label: "One large, two small", cells: 3 },
  quarters: { label: "Quarters", cells: 4 },
} as const;
export type LayoutId = keyof typeof LAYOUTS;
export const layoutIds = Object.keys(LAYOUTS) as [LayoutId, ...LayoutId[]];

interface FaceFacts { label: string; group: "basic" | "replica"; seconds: boolean; world: boolean }
/**
 * Every clock face. A replica recreates a real watch or clock under a name of our own. `world` faces can
 * show the time in other cities.
 */
export const CLOCK_FACES = {
  digital: { label: "Digital", group: "basic", seconds: false, world: false },
  analog: { label: "Analog", group: "basic", seconds: false, world: false },
  binary: { label: "Binary", group: "basic", seconds: false, world: false },
  word: { label: "Words", group: "basic", seconds: false, world: false },
  c3551: { label: "C-3551", group: "replica", seconds: true, world: false },
  c3299: { label: "World Time v1", group: "replica", seconds: true, world: true },
  c3437: { label: "World Time v2", group: "replica", seconds: true, world: true },
} as const satisfies Record<string, FaceFacts>;
export type ClockFace = keyof typeof CLOCK_FACES;
export const clockFaces = Object.keys(CLOCK_FACES) as [ClockFace, ...ClockFace[]];

const clock = z.object({
  type: z.literal("clock"),
  face: z.enum(clockFaces).default("digital"),
  showDate: z.boolean().default(true),
  /** Only for `world` faces: show the cities below in turn instead of home time. */
  worldTime: z.boolean().default(false),
  city1: z.enum(citySlots).default("LON"),
  city2: z.enum(citySlots).default("TYO"),
  city3: z.enum(citySlots).default("SYD"),
});
const date = z.object({ type: z.literal("date") });
const weather = z.object({ type: z.literal("weather"), detail: z.enum(["simple", "full"]).default("full") });
const news = z.object({
  type: z.literal("news"),
  feedUrl: z.url({ protocol: /^https?$/ }).default("https://feeds.bbci.co.uk/news/world/rss.xml"),
  count: z.number().int().min(1).max(8).default(4),
});
const text = z.object({
  type: z.literal("text"),
  text: z.string().max(500).default("Hello"),
  align: z.enum(["left", "center", "right"]).default("center"),
});
const image = z.object({
  type: z.literal("image"),
  /** data: URL. The studio downsizes images before saving; empty shows a placeholder. */
  src: z.string().max(4_000_000).regex(/^(data:image\/(png|jpeg|webp);base64,|$)/).default(""),
  fit: z.enum(["cover", "contain"]).default("cover"),
});

export const widgetSchema = z.discriminatedUnion("type", [clock, date, weather, news, text, image]);
export type Widget = z.infer<typeof widgetSchema>;
export type WidgetType = Widget["type"];
export type WidgetOf<T extends WidgetType> = Extract<Widget, { type: T }>;

export const themeIds = ["dark", "light"] as const;
export type ThemeId = (typeof themeIds)[number];

export const screenSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(1).max(60),
    layout: z.enum(layoutIds),
    theme: z.enum(themeIds).default("dark"),
    /** One entry per layout cell; null is an empty cell. */
    cells: z.array(widgetSchema.nullable()).max(4),
  })
  .refine((s) => s.cells.length === LAYOUTS[s.layout].cells, { error: "cells must match the layout", path: ["cells"] });
export type Screen = z.infer<typeof screenSchema>;

/** How often a screen's picture can change by the clock alone, ms. E-ink is too slow for seconds. */
export function redrawMs(screen: Screen | null | undefined, mono: boolean): number {
  const seconds = !mono && screen?.cells.some((w) => w?.type === "clock" && CLOCK_FACES[w.face].seconds);
  return seconds ? 1_000 : 60_000;
}

/** A widget of `type` with every option at its default. */
export function defaultWidget<T extends WidgetType>(type: T): WidgetOf<T> {
  return widgetSchema.parse({ type }) as WidgetOf<T>;
}

/** The same screen in another layout: cells keep their order, extras are dropped, gaps are null. */
export function withLayout(screen: Screen, layout: LayoutId): Screen {
  const cells = Array.from({ length: LAYOUTS[layout].cells }, (_, i) => screen.cells[i] ?? null);
  return { ...screen, layout, cells };
}
