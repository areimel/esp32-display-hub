import {
  formatDuration, isPlayable, LAYOUTS, loopSeconds, pageTheme, setPageCell,
  type LayoutId, type Library, type Page, type Playlist,
} from "@display-hub/core";

// Pure helpers of the playlist editor, on top of core's page edits.

export const updatePage = (playlist: Playlist, pageId: string, change: (page: Page) => Page): Playlist =>
  ({ ...playlist, pages: playlist.pages.map((page) => (page.id === pageId ? change(page) : page)) });

/** Puts a widget in a cell. A filled cell keeps its colours; a new one takes the page's. */
export const fillCell = (page: Page, index: number, widgetId: string): Page =>
  setPageCell(page, index, { widgetId, theme: page.cells[index]?.theme ?? pageTheme(page) });

/** What to ask before changing to a layout that has no room for some widgets; null when all fit. */
export function layoutWarning(library: Pick<Library, "widgets">, page: Page, layout: LayoutId): string | null {
  const { cells } = LAYOUTS[layout];
  const names = page.cells.slice(cells).flatMap((cell) =>
    cell ? [library.widgets.find((w) => w.id === cell.widgetId)?.name ?? "A missing widget"] : []);
  if (!names.length) return null;
  return `This layout has ${cells} ${cells === 1 ? "cell" : "cells"}. ${new Intl.ListFormat("en").format(names)} will be removed from the page.`;
}

/** The line under a playlist's name. */
export function repeatLine(playlist: Playlist): string {
  const playable = playlist.pages.filter(isPlayable).length;
  if (!playable) return "Nothing to show yet";
  return playable === 1 ? "Stays on one page" : `Repeats every ${formatDuration(loopSeconds(playlist))}`;
}

/** The short form for the list of playlists: the time for one round. */
export function loopLabel(playlist: Playlist): string {
  const playable = playlist.pages.filter(isPlayable).length;
  if (!playable) return "Empty";
  return playable === 1 ? "1 page" : formatDuration(loopSeconds(playlist));
}
