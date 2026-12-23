import { z } from "zod";
import { screenSchema } from "./screen.ts";

export const playlistSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  items: z.array(z.object({ id: z.string().min(1), screenId: z.string().min(1), seconds: z.number().int().min(5).max(86_400) })).max(100),
});
export type Playlist = z.infer<typeof playlistSchema>;
export type PlaylistItem = Playlist["items"][number];

/** What a display says about its panel. `round` and `mono` change how screens are drawn. */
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
  playlistId: z.string().nullable().default(null),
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
  version: z.literal(1),
  screens: z.array(screenSchema),
  playlists: z.array(playlistSchema),
  devices: z.array(deviceSchema),
  settings: settingsSchema,
});
export type Library = z.infer<typeof librarySchema>;
