import { visible } from "../safe.ts";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  copyScreen, LAYOUTS, layoutIds, newScreen, playlistsUsing, relayout, screenProblems, screenSchema, setCell, swapCells,
  themeIds, uniqueName, type HubState, type LayoutId, type Screen, type ThemeId,
} from "@display-hub/core";
import { requireYes, UsageError, wholeNumber, type Context, type Group, type Output } from "../command.ts";
import { findScreen, withTarget } from "../find.ts";
import { pretty, SHORTENED, table } from "../output.ts";
import { buildWidget, widgetHelp, widgetTypes } from "../widget.ts";
import { preview } from "./preview.ts";

const names = (state: HubState): string[] => state.library.screens.map((s) => s.name);
const cellWords = (screen: Screen): string => screen.cells.map((cell) => cell?.type ?? "empty").join(", ");

function layoutId(text: string): LayoutId {
  if (!(layoutIds as string[]).includes(text)) throw new UsageError(`Choose a layout: ${layoutIds.join(", ")}.`);
  return text as LayoutId;
}

export async function save(context: Context, screen: Screen, text: string): Promise<Output> {
  const problems = Object.entries(screenProblems(screen));
  if (problems.length) throw new Error(problems.map(([field, problem]) => `${field}: ${problem}`).join("\n"));
  await context.client.hub.saveScreen(screen);
  return { json: screen, text };
}

/** Finds the screen the first argument names, changes it and saves it. */
async function edit(context: Context, change: (screen: Screen) => Screen | Promise<Screen>, text: (screen: Screen) => string): Promise<Output> {
  const [screen] = await withTarget(context, findScreen);
  const next = await change(screen);
  return save(context, next, text(next));
}

const cellIndex = (screen: Screen, text: string): number => wholeNumber(text, "The cell", 1, screen.cells.length) - 1;

async function setCommand(context: Context): Promise<Output> {
  const type = context.arg(2);
  const file = context.text("file");
  if (file !== undefined && type !== "image") throw new UsageError("--file is for image widgets.");
  return edit(context, async (screen) => {
    const index = cellIndex(screen, context.arg(1));
    let widget = buildWidget(type, screen.cells[index] ?? null, context.list("option"));
    if (file !== undefined && widget?.type === "image") {
      const picture = await readFile(context.path(file));
      widget = { ...widget, src: await context.client.host.importPicture(picture.toString("base64")) };
    }
    return setCell(screen, index, widget);
  }, (screen) => `Saved ${visible(screen.name)}: ${cellWords(screen)}.`);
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
  const parsed = screenSchema.safeParse(value);
  if (!parsed.success) throw new Error(parsed.error.issues.map((i) => `${i.path.join(".") || "screen"}: ${i.message}`).join("\n"));
  if (parsed.data.cells.some((c) => c?.type === "image" && c.src.includes(SHORTENED))) {
    throw new Error("A picture in that file is shortened. Get the whole screen with: dhub screens show <screen> --json");
  }
  return save(context, parsed.data, `Saved ${visible(parsed.data.name)}.`);
}

export const screens: Group = {
  title: "Screens",
  commands: [
    {
      name: "screens list", summary: "All screens",
      async run({ client }) {
        const { library } = await client.hub.getState();
        const list = library.screens.map((s) => ({ id: s.id, name: s.name, layout: s.layout, theme: s.theme, widgets: s.cells.map((c) => c?.type ?? null) }));
        const rows = library.screens.map((s) => [s.name, s.layout, cellWords(s), s.id]);
        return { json: list, text: rows.length ? table([["Screen", "Layout", "Cells", "Id"], ...rows]) : "No screens." };
      },
    },
    {
      name: "screens show", args: "<screen>", summary: "One screen as JSON",
      async run(context) {
        const [screen] = await withTarget(context, findScreen);
        return { json: screen, text: pretty(screen) };
      },
    },
    {
      name: "screens create", args: "<name>", flags: `[--layout ${layoutIds.join("|")}]`, summary: "Make an empty screen",
      options: { layout: { type: "string" } },
      async run(context) {
        const layout = layoutId(context.text("layout") ?? "full");
        const taken = names(await context.client.hub.getState());
        const screen = { ...newScreen(randomUUID(), layout, taken), name: uniqueName(context.arg(0).trim(), taken) };
        return save(context, screen, `Created ${visible(screen.name)} (${LAYOUTS[layout].label}, ${screen.cells.length} cell${screen.cells.length === 1 ? "" : "s"}). Id ${screen.id}`);
      },
    },
    {
      name: "screens save", args: "<file|->", summary: "Add or replace a whole screen from JSON",
      run: saveFile,
    },
    {
      name: "screens set", args: `<screen> <cell> <${widgetTypes.join("|")}|empty>`, flags: "[--option key=value ...] [--file <picture>]",
      summary: "Put a widget in a cell (cells count from 1)",
      options: { option: { type: "string", multiple: true }, file: { type: "string" } },
      details: widgetHelp,
      run: setCommand,
    },
    {
      name: "screens layout", args: "<screen> <layout>", summary: "Change the layout; widgets that do not fit are dropped",
      async run(context) {
        const layout = layoutId(context.arg(1));
        let dropped: string[] = [];
        return edit(context, (screen) => {
          const next = relayout(screen, [], layout);
          dropped = next.spare.flatMap((cell) => (cell ? [cell.type] : []));
          return next.screen;
        }, (screen) => `${visible(screen.name)} is now ${LAYOUTS[layout].label}.${dropped.length ? ` Dropped: ${dropped.join(", ")}.` : ""}`);
      },
    },
    {
      name: "screens rename", args: "<screen> <name>", summary: "Rename a screen",
      run: (context) => edit(context, (screen) => ({ ...screen, name: context.arg(1).trim() }), (screen) => `Renamed to ${visible(screen.name)}.`),
    },
    {
      name: "screens theme", args: `<screen> <${themeIds.join("|")}>`, summary: "Dark or light",
      run(context) {
        const theme = context.arg(1) as ThemeId;
        if (!themeIds.includes(theme)) throw new UsageError(`Choose ${themeIds.join(" or ")}.`);
        return edit(context, (screen) => ({ ...screen, theme }), (screen) => `${visible(screen.name)} is now ${theme}.`);
      },
    },
    {
      name: "screens swap", args: "<screen> <cell> <cell>", summary: "Swap two cells",
      run: (context) => edit(context,
        (screen) => swapCells(screen, cellIndex(screen, context.arg(1)), cellIndex(screen, context.arg(2))),
        (screen) => `Saved ${visible(screen.name)}: ${cellWords(screen)}.`),
    },
    {
      name: "screens duplicate", args: "<screen>", flags: "[--name <name>]", summary: "Copy a screen",
      options: { name: { type: "string" } },
      async run(context) {
        const [screen, state] = await withTarget(context, findScreen);
        const copy = copyScreen(screen, randomUUID(), names(state));
        const name = context.text("name");
        if (name !== undefined) copy.name = uniqueName(name.trim(), names(state));
        return save(context, copy, `Created ${visible(copy.name)}. Id ${copy.id}`);
      },
    },
    {
      name: "screens delete", args: "<screen>", flags: "--yes", summary: "Delete a screen",
      options: { yes: { type: "boolean" } },
      async run(context) {
        const [screen, state] = await withTarget(context, findScreen);
        const using = playlistsUsing(state.library.playlists, screen.id).map((p) => visible(p.name));
        requireYes(context, `This deletes the screen ${visible(screen.name)}${using.length ? ` and removes it from these playlists: ${using.join(", ")}` : ""}.`);
        await context.client.hub.deleteScreen(screen.id);
        return { json: { deleted: screen.id }, text: `Deleted ${visible(screen.name)}.` };
      },
    },
    preview,
  ],
};
