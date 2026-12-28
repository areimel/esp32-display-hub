import { visible } from "./safe.ts";
import type { Device, HubState, Playlist, SavedWidget } from "@display-hub/core";
import type { Context } from "./command.ts";

interface Named { id: string; name: string }

/** By id, else by name without regard to case. A name two things share is refused. */
export function find<T extends Named>(items: readonly T[], ref: string, noun: string): T {
  const byId = items.find((item) => item.id === ref);
  if (byId) return byId;
  const wanted = ref.toLowerCase();
  const matches = items.filter((item) => item.name.toLowerCase() === wanted);
  if (matches.length === 1) return matches[0]!;
  if (!matches.length) throw new Error(`There is no ${noun} called "${visible(ref)}".`);
  throw new Error(`More than one ${noun} is called "${visible(ref)}". Use an id: ${matches.map((m) => visible(m.id)).join(", ")}`);
}

export const findWidget = (state: HubState, ref: string): SavedWidget => find(state.library.widgets, ref, "widget");
export const findPlaylist = (state: HubState, ref: string): Playlist => find(state.library.playlists, ref, "playlist");
export const findDisplay = (state: HubState, ref: string): Device => find(state.library.devices, ref, "display");

/** The state with the thing the first argument names. */
export async function withTarget<T>(context: Context, pick: (state: HubState, ref: string) => T): Promise<[T, HubState]> {
  const state = await context.client.hub.getState();
  return [pick(state, context.arg(0)), state];
}
