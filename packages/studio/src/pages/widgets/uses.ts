import { devicesPlaying, widgetUses, type Library, type WidgetUses } from "@display-hub/core";

// Where a widget is used, in words.

const list = new Intl.ListFormat("en", { type: "conjunction" });
export const listNames = (names: readonly string[]): string => list.format(names);
export const count = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? "" : "s"}`;

export const isUsed = (uses: WidgetUses): boolean => uses.playlists.length > 0 || uses.devices.length > 0;

/** The short line on a card. */
export function usedLine({ playlists, devices }: WidgetUses): string {
  const parts = [
    playlists.length ? `In ${playlists.map(({ playlist }) => playlist.name).join(", ")}` : "",
    devices.length ? `${playlists.length ? "on" : "On"} ${devices.map((d) => d.name).join(", ")}` : "",
  ].filter(Boolean);
  return parts.join(" · ") || "Not used";
}

/** Full sentences for the widget page, with page numbers. */
export function usedSentences(uses: WidgetUses): string {
  if (!isUsed(uses)) return "Not used yet.";
  const pages = uses.playlists.map(({ playlist, pages: at }) =>
    `${playlist.name} (${at.length === 1 ? "page" : "pages"} ${listNames(at.map((i) => String(i + 1)))})`);
  return [
    pages.length ? `Used in ${listNames(pages)}.` : "",
    uses.devices.length ? `Shown by itself on ${listNames(uses.devices.map((d) => d.name))}.` : "",
  ].filter(Boolean).join(" ");
}

export interface DeletionEffects {
  /** Playlists it is taken out of, and how many of their pages go with it. */
  playlists: { name: string; pagesRemoved: number }[];
  /** Displays left with nothing to show. */
  displays: string[];
}

/** What deleting a widget will change, by the same rules the hub applies. */
export function deletionEffects(library: Library, widgetId: string): DeletionEffects {
  const uses = widgetUses(library, widgetId);
  const blanked = [...uses.devices];
  const playlists = uses.playlists.map(({ playlist, pages }) => {
    // A page goes when the widget was the only thing on it.
    const only = playlist.pages.map((page) => page.cells.every((cell) => !cell || cell.widgetId === widgetId));
    if (only.every(Boolean)) blanked.push(...devicesPlaying(library.devices, playlist.id));
    return { name: playlist.name, pagesRemoved: pages.filter((i) => only[i]).length };
  });
  return { playlists, displays: blanked.map((d) => d.name) };
}
