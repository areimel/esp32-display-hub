import { z } from "zod";
import { sameValue, uniqueName } from "./draft.ts";
import { deviceSchema, settingsSchema, type Library, type Page, type Playlist } from "./library.ts";
import {
  cellsMismatch, defaultWidgetName, layoutIds, matchesLayout, themeIds, widgetSchema, type SavedWidget, type Widget,
} from "./widget.ts";

// Version 1 saved "screens": a layout, a theme and up to four widgets, which playlists pointed at.
// That shape lives only here.

const screenV1 = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(1).max(60),
    layout: z.enum(layoutIds),
    theme: z.enum(themeIds).default("dark"),
    cells: z.array(widgetSchema.nullable()).max(4),
  })
  .refine(matchesLayout, cellsMismatch);
type ScreenV1 = z.infer<typeof screenV1>;

const playlistV1 = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  items: z.array(z.object({ id: z.string().min(1), screenId: z.string().min(1), seconds: z.number().int().min(5).max(86_400) })).max(100),
});

const libraryV1 = z.object({
  version: z.literal(1),
  screens: z.array(screenV1),
  playlists: z.array(playlistV1),
  devices: z.array(deviceSchema.omit({ show: true }).extend({ playlistId: z.string().nullable().default(null) })),
  settings: settingsSchema,
});
type LibraryV1 = z.infer<typeof libraryV1>;

/** Brings a saved version 1 document to version 2. Anything else is returned as it is. */
export function migrateLibrary(raw: unknown): unknown {
  const parsed = libraryV1.safeParse(raw);
  return parsed.success ? fromV1(parsed.data) : raw;
}

function fromV1({ screens, playlists: lists, devices, settings }: LibraryV1): Library {
  const { widgets, idOf } = collectWidgets(screens);
  const toPage = (screen: ScreenV1, id: string, seconds: number): Page => ({
    id, layout: screen.layout, seconds,
    cells: screen.cells.map((widget) => widget && { widgetId: idOf(widget), theme: screen.theme }),
  });

  const playlists: Playlist[] = lists.map(({ id, name, items }) => ({
    id, name,
    pages: items.flatMap((item) => {
      const screen = screens.find((s) => s.id === item.screenId);
      return screen ? [toPage(screen, item.id, item.seconds)] : [];
    }),
  }));

  // An arrangement no playlist uses would be lost, so it becomes a playlist of its own.
  const played = new Set(lists.flatMap((p) => p.items.map((item) => item.screenId)));
  for (const screen of screens) {
    if (screen.cells.length === 1 || played.has(screen.id) || !screen.cells.some(Boolean)) continue;
    const ids = playlists.map((p) => p.id);
    playlists.push({
      id: ids.includes(screen.id) ? freeId(`${screen.id}-playlist`, ids) : screen.id,
      name: uniqueName(screen.name, playlists.map((p) => p.name)),
      pages: [toPage(screen, `${screen.id}-page`, 30)],
    });
  }

  return {
    version: 2, widgets, playlists, settings,
    devices: devices.map(({ playlistId, ...device }) => ({ ...device, show: playlistId === null ? null : { kind: "playlist", id: playlistId } })),
  };
}

/** One saved widget per distinct set of options. One-cell screens go first, so theirs keep the user's names. */
function collectWidgets(screens: ScreenV1[]): { widgets: SavedWidget[]; idOf: (widget: Widget) => string } {
  const widgets: SavedWidget[] = [];
  const find = (widget: Widget) => widgets.find((saved) => sameValue(saved.widget, widget));
  const add = (widget: Widget | null | undefined, id: string, name: (widget: Widget) => string) => {
    if (!widget || find(widget)) return;
    widgets.push({ id: freeId(id, widgets.map((w) => w.id)), name: uniqueName(name(widget), widgets.map((w) => w.name)), widget });
  };
  for (const { id, name, cells } of screens) if (cells.length === 1) add(cells[0], id, () => name);
  for (const { id, cells } of screens) {
    if (cells.length > 1) cells.forEach((widget, i) => add(widget, `${id}-${i + 1}`, defaultWidgetName));
  }
  return { widgets, idOf: (widget) => find(widget)!.id };
}

function freeId(base: string, taken: readonly string[]): string {
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}
