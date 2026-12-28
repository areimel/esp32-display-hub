import { z } from "zod";
import { citySlots } from "./cities.ts";

/** Layouts split a picture into cells; the number of cells is fixed per layout. */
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

/** A widget in the library, which any number of pages and displays can show. */
export const savedWidgetSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  widget: widgetSchema,
});
export type SavedWidget = z.infer<typeof savedWidgetSchema>;

/** For `refine`: everything with a layout has one entry per cell of it. */
export const matchesLayout = ({ layout, cells }: { layout: LayoutId; cells: readonly unknown[] }): boolean =>
  cells.length === LAYOUTS[layout].cells;
export const cellsMismatch = { error: "cells must match the layout", path: ["cells"] };

/** A widget of `type` with every option at its default. */
export function defaultWidget<T extends WidgetType>(type: T): WidgetOf<T> {
  return widgetSchema.parse({ type }) as WidgetOf<T>;
}

const TYPE_NAMES = { weather: "Weather", news: "Headlines", date: "Date", text: "Text", image: "Picture" } as const;

/** What to call a widget nobody has named yet. */
export function defaultWidgetName(widget: Widget): string {
  if (widget.type !== "clock") return TYPE_NAMES[widget.type];
  if (widget.face === "word") return "Word clock";
  const { label, group } = CLOCK_FACES[widget.face];
  return group === "basic" ? `${label} clock` : label;
}
