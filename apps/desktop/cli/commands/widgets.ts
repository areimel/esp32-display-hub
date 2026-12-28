import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  copyWidget, defaultWidgetName, isPlayable, newWidget, savedWidgetSchema, themeIds, uniqueName, widgetProblems, widgetScene, widgetUses,
  type HubState, type Library, type SavedWidget,
} from "@display-hub/core";
import { requireYes, UsageError, type Command, type Context, type Group, type Output } from "../command.ts";
import { findWidget, withTarget } from "../find.ts";
import { pretty, SHORTENED, table } from "../output.ts";
import { visible } from "../safe.ts";
import { changeWidget, themeFrom, widgetHelp, widgetType, widgetTypes } from "../widget.ts";
import { drawPreview, PREVIEW_FLAGS, previewOptions } from "./preview.ts";

const names = (state: HubState): string[] => state.library.widgets.map((w) => w.name);
const listed = (items: { name: string }[]): string => items.map((item) => visible(item.name)).join(", ");
const typeWords = ({ widget }: SavedWidget): string => (widget.type === "clock" ? `clock (${widget.face})` : widget.type);

/** Checks what the app does not: a name is one widget's only, and a widget keeps its type. */
async function store(context: Context, saved: SavedWidget, text: string): Promise<Output> {
  const problems = Object.entries(widgetProblems(saved));
  if (problems.length) throw new Error(problems.map(([field, problem]) => `${field}: ${problem}`).join("\n"));
  const { library } = await context.client.hub.getState();
  const old = library.widgets.find((w) => w.id === saved.id);
  if (old && old.widget.type !== saved.widget.type) {
    throw new Error(`${visible(old.name)} is a ${old.widget.type} widget, and a widget's type cannot change. Make a new one.`);
  }
  if (saved.name !== old?.name && library.widgets.some((w) => w.id !== saved.id && w.name === saved.name)) {
    throw new Error(`There is already a widget called "${visible(saved.name)}". Choose another name, or keep its id to replace it.`);
  }
  await context.client.hub.saveWidget(saved);
  return { json: saved, text };
}

/** Where else a change to this widget shows. */
function alsoOn(library: Library, id: string): string {
  const { playlists, devices } = widgetUses(library, id);
  const places = [...playlists.map((use) => use.playlist), ...devices];
  return places.length ? ` It is also on: ${listed(places)}.` : "";
}

async function create(context: Context): Promise<Output> {
  const type = widgetType(context.arg(0));
  const taken = names(await context.client.hub.getState());
  const made = newWidget(randomUUID(), type, taken);
  made.widget = await changeWidget(context, made.widget);
  // Named after the options asked for: an analog clock is not called "Digital clock".
  const name = context.text("name")?.trim() ?? defaultWidgetName(made.widget);
  made.name = name && uniqueName(name, taken);
  return store(context, made, `Created ${visible(made.name)}. Id ${made.id}`);
}

async function set(context: Context): Promise<Output> {
  if (!context.list("option").length && context.text("file") === undefined) {
    throw new UsageError("Say what to change with --option key=value or --file <picture>.");
  }
  const [saved, state] = await withTarget(context, findWidget);
  const next = { ...saved, widget: await changeWidget(context, saved.widget) };
  return store(context, next, `Saved ${visible(next.name)}.${alsoOn(state.library, next.id)}`);
}

async function saveFile(context: Context): Promise<Output> {
  const file = context.arg(0);
  const source = file === "-" ? await context.io.stdin() : await readFile(context.path(file), "utf8");
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new Error("That is not valid JSON.");
  }
  if (typeof value === "object" && value && !("id" in value)) value = { ...value, id: randomUUID() };
  const parsed = savedWidgetSchema.safeParse(value);
  if (!parsed.success) throw new Error(parsed.error.issues.map((i) => `${i.path.join(".") || "widget"}: ${i.message}`).join("\n"));
  const { widget } = parsed.data;
  if (widget.type === "image" && widget.src.includes(SHORTENED)) {
    throw new Error("The picture in that file is shortened. Get the whole widget with: dhub widgets show <widget> --json");
  }
  return store(context, parsed.data, `Saved ${visible(parsed.data.name)}.`);
}

/** What deleting a widget changes, in words. */
function deletion(library: Library, saved: SavedWidget): string {
  const { playlists, devices } = widgetUses(library, saved.id);
  const onPages = playlists.map(({ playlist, pages }) =>
    `${visible(playlist.name)} (page ${pages.map((i) => i + 1).join(", ")})`);
  const removed: string[] = [];
  const blank = [...devices];
  for (const { playlist, pages } of playlists) {
    const goes = pages.filter((i) => playlist.pages[i]!.cells.every((cell) => !cell || cell.widgetId === saved.id));
    if (!goes.length) continue;
    removed.push(`${visible(playlist.name)} (page ${goes.map((i) => i + 1).join(", ")})`);
    if (playlist.pages.every((page, i) => goes.includes(i) || !isPlayable(page))) {
      blank.push(...library.devices.filter(({ show }) => show?.kind === "playlist" && show.id === playlist.id));
    }
  }
  return [
    `This deletes the widget ${visible(saved.name)}.`,
    onPages.length ? `Its cells are emptied in: ${onPages.join("; ")}.` : "",
    removed.length ? `Pages left empty are removed: ${removed.join("; ")}.` : "",
    blank.length ? `These displays are left with nothing to show: ${listed(blank)}.` : "",
  ].filter(Boolean).join(" ");
}

const changes = { option: { type: "string", multiple: true }, file: { type: "string" } } as const;
const CHANGE_FLAGS = "[--option key=value ...] [--file <picture>]";

const preview: Command = {
  name: "widgets preview", args: "<widget>", flags: `${PREVIEW_FLAGS} [--theme ${themeIds.join("|")}]`,
  summary: "Draw a widget to a PNG, exactly as a display would show it",
  options: { ...previewOptions, theme: { type: "string" } },
  async run(context) {
    const [saved, state] = await withTarget(context, findWidget);
    return drawPreview(context, state, widgetScene(saved.widget, themeFrom(context) ?? "dark"));
  },
};

export const widgets: Group = {
  title: "Widgets",
  commands: [
    {
      name: "widgets list", summary: "All widgets, and where each is used",
      async run({ client }) {
        const { library } = await client.hub.getState();
        const list = library.widgets.map((w) => {
          const uses = widgetUses(library, w.id);
          const playlists = uses.playlists.map(({ playlist }) => ({ id: playlist.id, name: playlist.name }));
          const displays = uses.devices.map(({ id, name }) => ({ id, name }));
          return { id: w.id, name: w.name, type: w.widget.type, playlists, displays };
        });
        const rows = library.widgets.map((w, i) => {
          const used = [...list[i]!.playlists, ...list[i]!.displays].map((place) => place.name);
          return [w.name, typeWords(w), used.join(", ") || "-", w.id];
        });
        return { json: list, text: rows.length ? table([["Widget", "Type", "Used in", "Id"], ...rows]) : "No widgets." };
      },
    },
    {
      name: "widgets show", args: "<widget>", summary: "One widget as JSON",
      async run(context) {
        const [saved] = await withTarget(context, findWidget);
        return { json: saved, text: pretty(saved) };
      },
    },
    {
      name: "widgets create", args: `<${widgetTypes.join("|")}>`, flags: `[--name <name>] ${CHANGE_FLAGS}`,
      summary: "Make a widget", options: { ...changes, name: { type: "string" } }, details: widgetHelp, run: create,
    },
    {
      name: "widgets set", args: "<widget>", flags: CHANGE_FLAGS, summary: "Change a widget's options, everywhere it is used",
      options: changes, details: widgetHelp, run: set,
    },
    { name: "widgets save", args: "<file|->", summary: "Add or replace a whole widget from JSON", run: saveFile },
    {
      name: "widgets rename", args: "<widget> <name>", summary: "Rename a widget",
      async run(context) {
        const [saved] = await withTarget(context, findWidget);
        const next = { ...saved, name: context.arg(1).trim() };
        return store(context, next, `Renamed to ${visible(next.name)}.`);
      },
    },
    {
      name: "widgets duplicate", args: "<widget>", flags: "[--name <name>]", summary: "Copy a widget",
      options: { name: { type: "string" } },
      async run(context) {
        const [saved, state] = await withTarget(context, findWidget);
        const copy = copyWidget(saved, randomUUID(), names(state));
        const name = context.text("name");
        if (name !== undefined) copy.name = name.trim() && uniqueName(name.trim(), names(state));
        return store(context, copy, `Created ${visible(copy.name)}. Id ${copy.id}`);
      },
    },
    {
      name: "widgets delete", args: "<widget>", flags: "--yes", summary: "Delete a widget",
      options: { yes: { type: "boolean" } },
      async run(context) {
        const [saved, state] = await withTarget(context, findWidget);
        requireYes(context, deletion(state.library, saved));
        await context.client.hub.deleteWidget(saved.id);
        return { json: { deleted: saved.id }, text: `Deleted ${visible(saved.name)}.` };
      },
    },
    preview,
  ],
};
