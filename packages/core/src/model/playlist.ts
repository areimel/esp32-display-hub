import type { Device, Library, Page, PageCell, Playlist, Show } from "./library.ts";
import { MAX_PAGES, MAX_SECONDS, MIN_SECONDS } from "./limits.ts";
import { LAYOUTS, type LayoutId, type ThemeId } from "./widget.ts";

// Pure edits of one playlist and its pages, shared by the studio and the command line.

export { MAX_PAGES, MAX_SECONDS, MIN_SECONDS };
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

/** `cells` in order in another layout: extras are dropped, gaps are null. */
const fitCells = (cells: readonly PageCell[], layout: LayoutId): PageCell[] =>
  Array.from({ length: LAYOUTS[layout].cells }, (_, i) => cells[i] ?? null);

export const newPage = (id: string, layout: LayoutId = "full"): Page => ({ id, layout, seconds: 30, cells: fitCells([], layout) });

/** A full, dark page for each widget. */
export const widgetPages = (widgetIds: readonly string[], makeId: () => string, seconds = 30): Page[] =>
  widgetIds.map((widgetId) => ({ ...newPage(makeId()), seconds, cells: [{ widgetId, theme: "dark" }] }));

export const addPages = (playlist: Playlist, pages: readonly Page[]): Playlist =>
  ({ ...playlist, pages: [...playlist.pages, ...pages].slice(0, MAX_PAGES) });

export const setPageLayout = (page: Page, layout: LayoutId): Page => ({ ...page, layout, cells: fitCells(page.cells, layout) });

export const setPageCell = (page: Page, index: number, cell: PageCell): Page =>
  ({ ...page, cells: page.cells.map((old, i) => (i === index ? cell : old)) });

/** The theme of the first filled cell, which a newly filled one takes. */
export const pageTheme = (page: Page): ThemeId => page.cells.find((cell) => cell !== null)?.theme ?? "dark";

/** A filled cell keeps its theme and a new one takes the page's, unless one is given. */
export const fillCell = (page: Page, index: number, widgetId: string, theme?: ThemeId): Page =>
  setPageCell(page, index, { widgetId, theme: theme ?? page.cells[index]?.theme ?? pageTheme(page) });

/** Displays skip a page with nothing on it. */
export const isPlayable = (page: Page): boolean => page.cells.some((cell) => cell !== null);

export function pageLabel(library: Pick<Library, "widgets">, page: Page): string {
  const names = page.cells.flatMap((cell) => library.widgets.find((w) => w.id === cell?.widgetId)?.name ?? []);
  return names.length > 1 ? `${names.length} widgets` : (names[0] ?? "Empty page");
}

/** How long one round takes; empty pages are skipped. */
export const loopSeconds = (playlist: Playlist): number =>
  playlist.pages.filter(isPlayable).reduce((sum, page) => sum + page.seconds, 0);

export const copyPlaylist = (playlist: Playlist, name: string, makeId: () => string): Playlist =>
  ({ id: makeId(), name, pages: playlist.pages.map((page) => ({ ...page, id: makeId() })) });

export const devicesPlaying = (devices: readonly Device[], playlistId: string): Device[] =>
  devices.filter(({ show }) => show?.kind === "playlist" && show.id === playlistId);

/** The name of what a display shows; null for nothing, or for something that is gone. */
export function showLabel(library: Library, show: Show): string | null {
  if (!show) return null;
  const from = show.kind === "playlist" ? library.playlists : library.widgets;
  return from.find(({ id }) => id === show.id)?.name ?? null;
}
