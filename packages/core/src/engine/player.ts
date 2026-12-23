import type { Playlist, PlaylistItem } from "../model/library.ts";

/** Where one display is in its playlist. Null when there is nothing to show. */
export interface PlayerState {
  itemId: string;
  screenId: string;
  /** Place among all the playlist's items. */
  index: number;
  /** When this item started, ms. */
  since: number;
}

interface Entry { item: PlaylistItem; index: number }

/** Items whose screen still exists. */
const playable = (playlist: Playlist | undefined, screens: ReadonlySet<string>): Entry[] =>
  (playlist?.items ?? []).map((item, index) => ({ item, index })).filter((e) => screens.has(e.item.screenId));

const at = ({ item, index }: Entry, since: number): PlayerState => ({ itemId: item.id, screenId: item.screenId, index, since });

/**
 * Brings the state in line with the playlist as it is now: stays on the same item while it
 * exists, otherwise moves to whatever took its place.
 */
export function sync(state: PlayerState | null, playlist: Playlist | undefined, screens: ReadonlySet<string>, now: number): PlayerState | null {
  const entries = playable(playlist, screens);
  const same = state && entries.find((e) => e.item.id === state.itemId);
  // The clock may have been set back; an item must not outlive its time because of that.
  if (same) return at(same, Math.min(state.since, now));
  const next = entries.find((e) => e.index >= (state?.index ?? 0)) ?? entries[0];
  return next ? at(next, now) : null;
}

/** One place forward or back, wrapping, with the timer restarted. */
export function step(
  state: PlayerState | null, playlist: Playlist | undefined, screens: ReadonlySet<string>, by: 1 | -1, now: number,
): PlayerState | null {
  const current = sync(state, playlist, screens, now);
  if (!current) return null;
  const entries = playable(playlist, screens);
  const position = entries.findIndex((e) => e.item.id === current.itemId);
  return at(entries[(position + by + entries.length) % entries.length]!, now);
}

/** When the current item ends; null when there is nothing to move on to. */
export function endsAt(state: PlayerState | null, playlist: Playlist | undefined, screens: ReadonlySet<string>): number | null {
  if (!state || playable(playlist, screens).length < 2) return null;
  const item = playlist?.items[state.index];
  return item ? state.since + item.seconds * 1000 : null;
}

/** Moves on if the current item's time is up. One step, however long we were away. */
export function advance(state: PlayerState | null, playlist: Playlist | undefined, screens: ReadonlySet<string>, now: number): PlayerState | null {
  const current = sync(state, playlist, screens, now);
  const end = endsAt(current, playlist, screens);
  return end !== null && now >= end ? step(current, playlist, screens, 1, now) : current;
}
