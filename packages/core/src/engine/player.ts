import type { Page, Playlist } from "../model/library.ts";
import { isPlayable } from "../model/playlist.ts";

/** Where one display is in its playlist. Null when there is nothing to play. */
export interface PlayerState {
  pageId: string;
  /** Place among all the playlist's pages. */
  index: number;
  /** When this page started, ms. */
  since: number;
}

interface Entry { page: Page; index: number }

/** Pages with something on them. */
const playable = (playlist: Playlist | undefined): Entry[] =>
  (playlist?.pages ?? []).map((page, index) => ({ page, index })).filter((e) => isPlayable(e.page));

const at = ({ page, index }: Entry, since: number): PlayerState => ({ pageId: page.id, index, since });

/**
 * Brings the state in line with the playlist as it is now: stays on the same page while it
 * can be played, otherwise moves to whatever took its place.
 */
export function sync(state: PlayerState | null, playlist: Playlist | undefined, now: number): PlayerState | null {
  const entries = playable(playlist);
  const same = state && entries.find((e) => e.page.id === state.pageId);
  // The clock may have been set back; a page must not outlive its time because of that.
  if (same) return at(same, Math.min(state.since, now));
  const next = entries.find((e) => e.index >= (state?.index ?? 0)) ?? entries[0];
  return next ? at(next, now) : null;
}

/** One place forward or back, wrapping, with the timer restarted. */
export function step(state: PlayerState | null, playlist: Playlist | undefined, by: 1 | -1, now: number): PlayerState | null {
  const current = sync(state, playlist, now);
  if (!current) return null;
  const entries = playable(playlist);
  const position = entries.findIndex((e) => e.page.id === current.pageId);
  return at(entries[(position + by + entries.length) % entries.length]!, now);
}

/** When the current page ends; null when there is nothing to move on to. */
export function endsAt(state: PlayerState | null, playlist: Playlist | undefined): number | null {
  if (!state || playable(playlist).length < 2) return null;
  const page = playlist?.pages[state.index];
  return page ? state.since + page.seconds * 1000 : null;
}

/** Moves on if the current page's time is up. One step, however long we were away. */
export function advance(state: PlayerState | null, playlist: Playlist | undefined, now: number): PlayerState | null {
  const current = sync(state, playlist, now);
  const end = endsAt(current, playlist);
  return end !== null && now >= end ? step(current, playlist, 1, now) : current;
}
