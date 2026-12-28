import { randomUUID } from "node:crypto";
import {
  addPages, fillCell, LAYOUTS, layoutIds, MAX_PAGES, newPage, pageScene, setPageCell, setPageLayout, themeIds,
  type LayoutId,
} from "@display-hub/core";
import { UsageError, wholeNumber, type Command, type Context, type Output } from "../command.ts";
import { findPlaylist, findWidget, withTarget } from "../find.ts";
import { visible } from "../safe.ts";
import { themeFrom } from "../widget.ts";
import { edit, position, replacePage, save, secondsFrom, widgetName } from "./playlistEdit.ts";
import { drawPreview, PREVIEW_FLAGS, previewOptions } from "./preview.ts";

// The commands that work on one page of a playlist.

function layoutId(text: string): LayoutId {
  if (!(layoutIds as string[]).includes(text)) throw new UsageError(`Choose a layout: ${layoutIds.join(", ")}.`);
  return text as LayoutId;
}

async function addPage(context: Context): Promise<Output> {
  const layout = layoutId(context.text("layout") ?? "full");
  const given = context.text("seconds");
  const [playlist, state] = await withTarget(context, findPlaylist);
  if (playlist.pages.length >= MAX_PAGES) throw new Error(`A playlist holds at most ${MAX_PAGES} pages.`);
  const page = newPage(randomUUID(), layout);
  if (given !== undefined) page.seconds = secondsFrom(given);
  const next = addPages(playlist, [page]);
  return save(context, state, next, `Added page ${next.pages.length}. It is skipped until a cell is filled.`);
}

async function changeLayout(context: Context): Promise<Output> {
  const layout = layoutId(context.arg(2));
  const [playlist, state] = await withTarget(context, findPlaylist);
  const index = position(playlist, context.arg(1));
  const page = playlist.pages[index]!;
  const dropped = page.cells.slice(LAYOUTS[layout].cells).flatMap((cell) => (cell ? [visible(widgetName(state, cell.widgetId))] : []));
  const note = `Page ${index + 1} is now ${LAYOUTS[layout].label}.${dropped.length ? ` Dropped: ${dropped.join(", ")}.` : ""}`;
  return save(context, state, replacePage(playlist, index, setPageLayout(page, layout)), note);
}

async function setCell(context: Context): Promise<Output> {
  const theme = themeFrom(context);
  const ref = context.arg(3);
  return edit(context, (playlist, state) => {
    // A widget may be called "Empty"; it wins over the keyword.
    const word = ref.toLowerCase();
    const empty = word === "empty" && !state.library.widgets.some((w) => w.id === ref || w.name.toLowerCase() === word);
    if (empty && theme) throw new UsageError("An empty cell has no theme.");
    const index = position(playlist, context.arg(1));
    const page = playlist.pages[index]!;
    const cell = wholeNumber(context.arg(2), "The cell", 1, page.cells.length) - 1;
    const next = empty ? setPageCell(page, cell, null) : fillCell(page, cell, findWidget(state, ref).id, theme);
    return replacePage(playlist, index, next);
  });
}

export const pageCommands: Command[] = [
  {
    name: "playlists page", args: "<playlist>", flags: "[--layout <layout>] [--seconds <n>]", summary: "Add an empty page to the end",
    options: { layout: { type: "string" }, seconds: { type: "string" } },
    details: () => `Layouts: ${layoutIds.map((id) => `${id} (${LAYOUTS[id].cells})`).join(", ")}, with their number of cells.`,
    run: addPage,
  },
  {
    name: "playlists layout", args: `<playlist> <page> <${layoutIds.join("|")}>`,
    summary: "Change a page's layout; widgets that do not fit are dropped",
    run: changeLayout,
  },
  {
    name: "playlists cell", args: "<playlist> <page> <cell> <widget|empty>", flags: `[--theme ${themeIds.join("|")}]`,
    summary: "Put a widget in a cell of a page, or empty it (pages and cells count from 1)",
    options: { theme: { type: "string" } },
    run: setCell,
  },
  {
    name: "playlists preview", args: "<playlist> <page>", flags: PREVIEW_FLAGS,
    summary: "Draw a page to a PNG, exactly as a display would show it",
    options: previewOptions,
    async run(context) {
      const [playlist, state] = await withTarget(context, findPlaylist);
      return drawPreview(context, state, pageScene(state.library, playlist.pages[position(playlist, context.arg(1))]!));
    },
  },
];
