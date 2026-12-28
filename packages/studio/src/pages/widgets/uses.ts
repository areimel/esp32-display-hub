import type { WidgetUses } from "@display-hub/core";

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
