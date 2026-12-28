import { z } from "zod";
import { MAX_PAGES, MAX_SECONDS, MIN_SECONDS } from "./limits.ts";
import { cellsMismatch, layoutIds, matchesLayout, savedWidgetSchema, themeIds } from "./widget.ts";

/** One cell of a page: a saved widget and its colours; null is an empty cell. */
export const cellSchema = z.object({ widgetId: z.string().min(1), theme: z.enum(themeIds).default("dark") }).nullable();
export type PageCell = z.infer<typeof cellSchema>;

export const pageSchema = z
  .object({
    id: z.string().min(1),
    layout: z.enum(layoutIds),
    seconds: z.number().int().min(MIN_SECONDS).max(MAX_SECONDS),
    /** One entry per layout cell. */
    cells: z.array(cellSchema).max(4),
  })
  .refine(matchesLayout, cellsMismatch);
export type Page = z.infer<typeof pageSchema>;

export const playlistSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  pages: z.array(pageSchema).max(MAX_PAGES),
});
export type Playlist = z.infer<typeof playlistSchema>;

/** What a display shows: a playlist, one widget by itself, or nothing. */
export const showSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("playlist"), id: z.string().min(1) }),
    z.object({ kind: z.literal("widget"), id: z.string().min(1), theme: z.enum(themeIds) }),
  ])
  .nullable();
export type Show = z.infer<typeof showSchema>;

/** What a display says about its panel. `round` and `mono` change how pictures are drawn. */
export const panelSchema = z.object({
  w: z.number().int().min(32).max(2048),
  h: z.number().int().min(32).max(2048),
  round: z.boolean(),
  mono: z.boolean(),
});
export type Panel = z.infer<typeof panelSchema>;

/** A paired display. Its token is kept apart, in the secret store. */
export const deviceSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  model: z.string(),
  host: z.string().min(1),
  port: z.number().int().min(1).max(65_535),
  panel: panelSchema,
  brightness: z.number().int().min(1).max(255).default(128),
  show: showSchema.default(null),
});
export type Device = z.infer<typeof deviceSchema>;

export const settingsSchema = z.object({
  location: z.object({ name: z.string(), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).nullable().default(null),
  units: z.enum(["metric", "imperial"]).default("imperial"),
  hour24: z.boolean().default(false),
  /** IANA zone; null follows the computer. */
  timeZone: z.string().nullable().default(null),
});
export type Settings = z.infer<typeof settingsSchema>;

/** Everything the user makes; saved as one JSON document. */
export const librarySchema = z.object({
  version: z.literal(2),
  widgets: z.array(savedWidgetSchema),
  playlists: z.array(playlistSchema),
  devices: z.array(deviceSchema),
  settings: settingsSchema,
});
export type Library = z.infer<typeof librarySchema>;
