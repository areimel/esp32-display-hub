import { visible } from "../safe.ts";
import { randomUUID } from "node:crypto";
import {
  addScreens, copyPlaylist, devicesPlaying, formatDuration, loopSeconds, MAX_ITEMS, MAX_SECONDS, MIN_SECONDS, moveItem,
  playlistSchema, uniqueName, type HubState, type Playlist,
} from "@display-hub/core";
import { requireYes, wholeNumber, type Context, type Group, type Output } from "../command.ts";
import { findPlaylist, findScreen, withTarget } from "../find.ts";
import { table } from "../output.ts";

const names = (state: HubState): string[] => state.library.playlists.map((p) => p.name);
const screenName = (state: HubState, id: string): string => state.library.screens.find((s) => s.id === id)?.name ?? id;
const secondsFrom = (text: string): number => wholeNumber(text, "The time in seconds", MIN_SECONDS, MAX_SECONDS);

/** Positions are counted from 1 by people and from 0 here. */
const position = (playlist: Playlist, text: string): number => wholeNumber(text, "The position", 1, playlist.items.length) - 1;

function describe(state: HubState, playlist: Playlist): string {
  const head = `${visible(playlist.name)} (${formatDuration(loopSeconds(playlist))} per loop). Id ${playlist.id}`;
  const rows = playlist.items.map((item, i) => [String(i + 1), screenName(state, item.screenId), formatDuration(item.seconds)]);
  return `${head}\n${rows.length ? table(rows) : "No screens yet."}`;
}

async function save(context: Context, state: HubState, playlist: Playlist): Promise<Output> {
  const parsed = playlistSchema.safeParse(playlist);
  if (!parsed.success) throw new Error("Give the playlist a name of 1 to 60 characters.");
  await context.client.hub.savePlaylist(playlist);
  return { json: playlist, text: describe(state, playlist) };
}

async function edit(context: Context, change: (playlist: Playlist, state: HubState) => Playlist): Promise<Output> {
  const [playlist, state] = await withTarget(context, findPlaylist);
  return save(context, state, change(playlist, state));
}

/** Adds the screens named from argument `from` on, each for --seconds. */
function withScreens(context: Context, state: HubState, playlist: Playlist, from: number): Playlist {
  const ids = context.args.slice(from).map((ref) => findScreen(state, ref).id);
  if (playlist.items.length + ids.length > MAX_ITEMS) throw new Error(`A playlist holds at most ${MAX_ITEMS} screens.`);
  const given = context.text("seconds");
  const seconds = given === undefined ? undefined : secondsFrom(given);
  const next = addScreens(playlist, ids, randomUUID);
  if (seconds === undefined) return next;
  return { ...next, items: next.items.map((item, i) => (i < playlist.items.length ? item : { ...item, seconds })) };
}

const seconds = { seconds: { type: "string" } } as const;

export const playlists: Group = {
  title: "Playlists",
  commands: [
    {
      name: "playlists list", summary: "All playlists",
      async run({ client }) {
        const { library } = await client.hub.getState();
        const rows = library.playlists.map((p) => [
          p.name, String(p.items.length), formatDuration(loopSeconds(p)),
          devicesPlaying(library.devices, p.id).map((d) => d.name).join(", ") || "-", p.id,
        ]);
        return { json: library.playlists, text: rows.length ? table([["Playlist", "Screens", "Loop", "Playing on", "Id"], ...rows]) : "No playlists." };
      },
    },
    {
      name: "playlists show", args: "<playlist>", summary: "Screens and times in one playlist",
      async run(context) {
        const [playlist, state] = await withTarget(context, findPlaylist);
        return { json: playlist, text: describe(state, playlist) };
      },
    },
    {
      name: "playlists create", args: "<name> [screen...]", flags: "[--seconds <n>]", summary: "Make a playlist", options: seconds,
      async run(context) {
        const state = await context.client.hub.getState();
        const empty = { id: randomUUID(), name: uniqueName(context.arg(0).trim(), names(state)), items: [] };
        return save(context, state, withScreens(context, state, empty, 1));
      },
    },
    {
      name: "playlists add", args: "<playlist> <screen> [screen...]", flags: "[--seconds <n>]", summary: "Add screens to the end", options: seconds,
      run: (context) => edit(context, (playlist, state) => withScreens(context, state, playlist, 1)),
    },
    {
      name: "playlists remove", args: "<playlist> <position>", summary: "Take out the screen at a position",
      run: (context) => edit(context, (playlist) => {
        const index = position(playlist, context.arg(1));
        return { ...playlist, items: playlist.items.filter((_, i) => i !== index) };
      }),
    },
    {
      name: "playlists move", args: "<playlist> <from> <to>", summary: "Move a screen to another position",
      run: (context) => edit(context, (playlist) =>
        ({ ...playlist, items: moveItem(playlist.items, position(playlist, context.arg(1)), position(playlist, context.arg(2))) })),
    },
    {
      name: "playlists time", args: "<playlist> <position> <seconds>", summary: "How long one screen stays",
      run: (context) => edit(context, (playlist) => {
        const index = position(playlist, context.arg(1));
        const time = secondsFrom(context.arg(2));
        return { ...playlist, items: playlist.items.map((item, i) => (i === index ? { ...item, seconds: time } : item)) };
      }),
    },
    {
      name: "playlists rename", args: "<playlist> <name>", summary: "Rename a playlist",
      run: (context) => edit(context, (playlist) => ({ ...playlist, name: context.arg(1).trim() })),
    },
    {
      name: "playlists duplicate", args: "<playlist>", flags: "[--name <name>]", summary: "Copy a playlist",
      options: { name: { type: "string" } },
      async run(context) {
        const [playlist, state] = await withTarget(context, findPlaylist);
        const name = uniqueName(context.text("name")?.trim() ?? `${playlist.name.slice(0, 55)} copy`, names(state));
        return save(context, state, copyPlaylist(playlist, name, randomUUID));
      },
    },
    {
      name: "playlists delete", args: "<playlist>", flags: "--yes", summary: "Delete a playlist",
      options: { yes: { type: "boolean" } },
      async run(context) {
        const [playlist, state] = await withTarget(context, findPlaylist);
        const playing = devicesPlaying(state.library.devices, playlist.id).map((d) => visible(d.name));
        requireYes(context, `This deletes the playlist ${visible(playlist.name)}${playing.length ? ` and leaves these displays without one: ${playing.join(", ")}` : ""}.`);
        await context.client.hub.deletePlaylist(playlist.id);
        return { json: { deleted: playlist.id }, text: `Deleted ${visible(playlist.name)}.` };
      },
    },
  ],
};
