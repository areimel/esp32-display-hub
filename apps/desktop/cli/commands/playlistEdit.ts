import {
  formatDuration, LAYOUTS, loopSeconds, MAX_SECONDS, MIN_SECONDS, playlistSchema,
  type HubState, type Page, type Playlist,
} from "@display-hub/core";
import { wholeNumber, type Context, type Output } from "../command.ts";
import { findPlaylist, withTarget } from "../find.ts";
import { table } from "../output.ts";
import { visible } from "../safe.ts";

// What the playlist commands and the page commands share.

export const secondsFrom = (text: string): number => wholeNumber(text, "The time in seconds", MIN_SECONDS, MAX_SECONDS);

/** Page positions are counted from 1 by people and from 0 here. */
export const position = (playlist: Playlist, text: string): number => wholeNumber(text, "The page", 1, playlist.pages.length) - 1;

export const widgetName = (state: HubState, id: string): string => state.library.widgets.find((w) => w.id === id)?.name ?? id;

const cellWords = (state: HubState, page: Page): string =>
  page.cells.map((cell) => (cell ? `${widgetName(state, cell.widgetId)}${cell.theme === "light" ? " (light)" : ""}` : "empty")).join(", ");

export function describe(state: HubState, playlist: Playlist): string {
  const head = `${visible(playlist.name)} (${formatDuration(loopSeconds(playlist))} per loop). Id ${playlist.id}`;
  const rows = playlist.pages.map((page, i) => [String(i + 1), LAYOUTS[page.layout].label, cellWords(state, page), formatDuration(page.seconds)]);
  return `${head}\n${rows.length ? table(rows) : "No pages yet."}`;
}

export async function save(context: Context, state: HubState, playlist: Playlist, note = ""): Promise<Output> {
  const parsed = playlistSchema.safeParse(playlist);
  if (!parsed.success) throw new Error("Give the playlist a name of 1 to 60 characters.");
  await context.client.hub.savePlaylist(playlist);
  return { json: playlist, text: `${note ? `${note}\n` : ""}${describe(state, playlist)}` };
}

/** Finds the playlist the first argument names, changes it and saves it. */
export async function edit(context: Context, change: (playlist: Playlist, state: HubState) => Playlist): Promise<Output> {
  const [playlist, state] = await withTarget(context, findPlaylist);
  return save(context, state, change(playlist, state));
}

export const replacePage = (playlist: Playlist, index: number, page: Page): Playlist =>
  ({ ...playlist, pages: playlist.pages.map((old, i) => (i === index ? page : old)) });
