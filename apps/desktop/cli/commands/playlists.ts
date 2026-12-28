import { visible } from "../safe.ts";
import { randomUUID } from "node:crypto";
import {
  addPages, copyName, copyPlaylist, devicesPlaying, formatDuration, loopSeconds, MAX_PAGES, moveItem, uniqueName, widgetPages,
  type HubState, type Playlist,
} from "@display-hub/core";
import { requireYes, type Context, type Group } from "../command.ts";
import { findPlaylist, findWidget, withTarget } from "../find.ts";
import { table } from "../output.ts";
import { pageCommands } from "./pages.ts";
import { describe, edit, position, replacePage, save, secondsFrom } from "./playlistEdit.ts";

const names = (state: HubState): string[] => state.library.playlists.map((p) => p.name);

/** Adds a full page for each widget named from argument `from` on, each for --seconds. */
function withWidgets(context: Context, state: HubState, playlist: Playlist, from: number): Playlist {
  const ids = context.args.slice(from).map((ref) => findWidget(state, ref).id);
  if (playlist.pages.length + ids.length > MAX_PAGES) throw new Error(`A playlist holds at most ${MAX_PAGES} pages.`);
  const given = context.text("seconds");
  return addPages(playlist, widgetPages(ids, randomUUID, given === undefined ? undefined : secondsFrom(given)));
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
          p.name, String(p.pages.length), formatDuration(loopSeconds(p)),
          devicesPlaying(library.devices, p.id).map((d) => d.name).join(", ") || "-", p.id,
        ]);
        return { json: library.playlists, text: rows.length ? table([["Playlist", "Pages", "Loop", "Playing on", "Id"], ...rows]) : "No playlists." };
      },
    },
    {
      name: "playlists show", args: "<playlist>", summary: "Pages, widgets and times of one playlist",
      async run(context) {
        const [playlist, state] = await withTarget(context, findPlaylist);
        return { json: playlist, text: describe(state, playlist) };
      },
    },
    {
      name: "playlists create", args: "<name> [widget...]", flags: "[--seconds <n>]", summary: "Make a playlist", options: seconds,
      async run(context) {
        const state = await context.client.hub.getState();
        const empty = { id: randomUUID(), name: uniqueName(context.arg(0).trim(), names(state)), pages: [] };
        return save(context, state, withWidgets(context, state, empty, 1));
      },
    },
    {
      name: "playlists add", args: "<playlist> <widget> [widget...]", flags: "[--seconds <n>]", summary: "Add a full page for each widget", options: seconds,
      run: (context) => edit(context, (playlist, state) => withWidgets(context, state, playlist, 1)),
    },
    {
      name: "playlists remove", args: "<playlist> <page>", summary: "Take out the page at a position",
      run: (context) => edit(context, (playlist) => {
        const index = position(playlist, context.arg(1));
        return { ...playlist, pages: playlist.pages.filter((_, i) => i !== index) };
      }),
    },
    {
      name: "playlists move", args: "<playlist> <from> <to>", summary: "Move a page to another position",
      run: (context) => edit(context, (playlist) =>
        ({ ...playlist, pages: moveItem(playlist.pages, position(playlist, context.arg(1)), position(playlist, context.arg(2))) })),
    },
    {
      name: "playlists time", args: "<playlist> <page> <seconds>", summary: "How long one page stays",
      run: (context) => edit(context, (playlist) => {
        const index = position(playlist, context.arg(1));
        const time = secondsFrom(context.arg(2));
        return replacePage(playlist, index, { ...playlist.pages[index]!, seconds: time });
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
        const given = context.text("name")?.trim();
        const name = given === undefined ? copyName(playlist.name, names(state)) : uniqueName(given, names(state));
        return save(context, state, copyPlaylist(playlist, name, randomUUID));
      },
    },
    {
      name: "playlists delete", args: "<playlist>", flags: "--yes", summary: "Delete a playlist",
      options: { yes: { type: "boolean" } },
      async run(context) {
        const [playlist, state] = await withTarget(context, findPlaylist);
        const playing = devicesPlaying(state.library.devices, playlist.id).map((d) => visible(d.name));
        requireYes(context, `This deletes the playlist ${visible(playlist.name)}${playing.length ? ` and leaves these displays with nothing to show: ${playing.join(", ")}` : ""}.`);
        await context.client.hub.deletePlaylist(playlist.id);
        return { json: { deleted: playlist.id }, text: `Deleted ${visible(playlist.name)}.` };
      },
    },
    ...pageCommands,
  ],
};
