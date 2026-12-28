import type { Device, Library, Playlist } from "./library.ts";
import { devicesPlaying } from "./playlist.ts";
import { defaultWidget, defaultWidgetName, savedWidgetSchema, type SavedWidget, type WidgetType } from "./widget.ts";

// Pure edits of one saved widget, shared by the studio's editor and the command line.

export function newWidget(id: string, type: WidgetType, taken: readonly string[]): SavedWidget {
  const widget = defaultWidget(type);
  return { id, name: uniqueName(defaultWidgetName(widget), taken), widget };
}

/** `base`, or `base 2`, `base 3`… when taken in any case; never longer than the schema allows. */
export function uniqueName(base: string, taken: readonly string[]): string {
  const used = new Set(taken.map((name) => name.toLowerCase()));
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "" : ` ${n}`;
    const name = `${base.slice(0, 60 - suffix.length).trimEnd()}${suffix}`;
    if (!used.has(name.toLowerCase())) return name;
  }
}

/** The name of a copy of `name`. */
export const copyName = (name: string, taken: readonly string[]): string => uniqueName(`${name.slice(0, 55)} copy`, taken);

export const copyWidget = (saved: SavedWidget, id: string, taken: readonly string[]): SavedWidget =>
  ({ ...structuredClone(saved), id, name: copyName(saved.name, taken) });

/** Key order does not count, so a widget set back to what it was is not a change. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length
    && keys.every((k) => k in b && sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Problems in plain words, keyed by field: "name" or "widget.<option>". */
export function widgetProblems(saved: SavedWidget): Record<string, string> {
  const result = savedWidgetSchema.safeParse(saved);
  if (result.success) return {};
  const problems: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".");
    problems[key] ??= plainProblem(saved, issue.path, issue.message);
  }
  return problems;
}

function plainProblem(saved: SavedWidget, path: PropertyKey[], fallback: string): string {
  const field = path.at(-1);
  if (path[0] === "name") return saved.name.trim() ? "Keep the name to 60 characters or fewer." : "Give the widget a name.";
  if (field === "feedUrl") return "Enter a web address that starts with http:// or https://.";
  if (field === "count") return "Choose between 1 and 8 headlines.";
  if (field === "text") return "Keep the text to 500 characters or fewer.";
  if (field === "src") return "That picture is too large or not a PNG, JPEG or WebP.";
  return fallback;
}

export interface WidgetUses {
  /** Playlists with the widget on a page; `pages` counts from 0. */
  playlists: { playlist: Playlist; pages: number[] }[];
  /** Displays showing it directly. */
  devices: Device[];
}

export function widgetUses(library: Library, widgetId: string): WidgetUses {
  const playlists = library.playlists.flatMap((playlist) => {
    const pages = playlist.pages.flatMap((page, i) => (page.cells.some((cell) => cell?.widgetId === widgetId) ? [i] : []));
    return pages.length ? [{ playlist, pages }] : [];
  });
  return { playlists, devices: library.devices.filter(({ show }) => show?.kind === "widget" && show.id === widgetId) };
}

export interface DeletionEffects {
  /** Playlists the widget is taken out of, and how many of their pages go because it was all they showed. */
  playlists: { playlist: Playlist; pagesRemoved: number }[];
  /** Displays left with nothing to show. */
  devices: Device[];
}

/** What deleting a widget will change, by the rules of `deleteWidget` in engine/edits.ts. */
export function deletionEffects(library: Library, widgetId: string): DeletionEffects {
  const uses = widgetUses(library, widgetId);
  const blank = new Set(uses.devices);
  const playlists = uses.playlists.map(({ playlist, pages }) => {
    const pagesRemoved = pages.filter((i) => playlist.pages[i]!.cells.every((cell) => !cell || cell.widgetId === widgetId)).length;
    if (pagesRemoved === playlist.pages.length) devicesPlaying(library.devices, playlist.id).forEach((device) => blank.add(device));
    return { playlist, pagesRemoved };
  });
  return { playlists, devices: library.devices.filter((device) => blank.has(device)) };
}
