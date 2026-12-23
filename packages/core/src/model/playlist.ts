import type { Device, Playlist, PlaylistItem } from "./library.ts";

// Pure edits of one playlist, shared by the studio and the command line.

export const MIN_SECONDS = 5;
export const MAX_SECONDS = 86_400;
export const MAX_ITEMS = 100;
export const PRESET_SECONDS = [15, 30, 60, 300] as const;

/** Moves the item at `from` so it ends up at `to`. Out-of-range moves change nothing. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export const clampSeconds = (seconds: number): number =>
  Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, Math.round(seconds)));

/** "45 s", "1 min", "1 min 30 s", "2 h 5 min". */
export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h && `${h} h`, m && `${m} min`, (s || !seconds) && `${s} s`].filter(Boolean).join(" ");
}

export type DurationUnit = "seconds" | "minutes";
export const splitDuration = (seconds: number): { value: number; unit: DurationUnit } =>
  seconds >= 60 && seconds % 60 === 0 ? { value: seconds / 60, unit: "minutes" } : { value: seconds, unit: "seconds" };

/** A typed custom time in seconds, or null when it is not a number. */
export function parseDuration(text: string, unit: DurationUnit): number | null {
  const value = Number(text);
  if (!text.trim() || !Number.isFinite(value)) return null;
  return clampSeconds(value * (unit === "minutes" ? 60 : 1));
}

export const loopSeconds = (playlist: Playlist): number => playlist.items.reduce((sum, item) => sum + item.seconds, 0);

export function addScreens(playlist: Playlist, screenIds: readonly string[], makeId: () => string): Playlist {
  const room = Math.max(0, MAX_ITEMS - playlist.items.length);
  const added: PlaylistItem[] = screenIds.slice(0, room).map((screenId) => ({ id: makeId(), screenId, seconds: 30 }));
  return { ...playlist, items: [...playlist.items, ...added] };
}

export const copyPlaylist = (playlist: Playlist, name: string, makeId: () => string): Playlist =>
  ({ id: makeId(), name, items: playlist.items.map((item) => ({ ...item, id: makeId() })) });

export const devicesPlaying = (devices: readonly Device[], playlistId: string): Device[] =>
  devices.filter((d) => d.playlistId === playlistId);
