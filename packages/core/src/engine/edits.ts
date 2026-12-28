import { z } from "zod";
import { sameValue } from "../model/draft.ts";
import {
  deviceSchema, playlistSchema, settingsSchema, type Device, type Library, type Page, type Playlist, type Settings,
} from "../model/library.ts";
import { isPlayable } from "../model/playlist.ts";
import { savedWidgetSchema, type SavedWidget } from "../model/widget.ts";

// Pure edits of the library. Each returns a new document (or the same one when nothing changes)
// and throws a message fit to show.

export type DevicePatch = Partial<Pick<Device, "name" | "brightness" | "show">>;

function check<T>(schema: z.ZodType<T>, value: unknown, what: string): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const path = issue?.path.join(".");
  throw new Error(`Invalid ${what}${path ? ` (${path})` : ""}: ${issue?.message ?? "not accepted"}`);
}

const upsert = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

export function saveWidget(library: Library, widget: SavedWidget): Library {
  const next = check(savedWidgetSchema, widget, "widget");
  const old = library.widgets.find((w) => w.id === next.id)?.widget;
  // The same options keep their object, so renaming a widget does not redraw the displays showing it.
  if (old && sameValue(old, next.widget)) next.widget = old;
  return { ...library, widgets: upsert(library.widgets, next) };
}

/** Empties the cells that used the widget, removes pages that leaves empty, and blanks displays showing it. */
export function deleteWidget(library: Library, id: string): Library {
  if (!library.widgets.some((w) => w.id === id)) return library;
  const uses = (page: Page) => page.cells.some((cell) => cell?.widgetId === id);
  const without = (page: Page): Page[] => {
    if (!uses(page)) return [page];
    const next = { ...page, cells: page.cells.map((cell) => (cell?.widgetId === id ? null : cell)) };
    return isPlayable(next) ? [next] : [];
  };
  return {
    ...library,
    widgets: library.widgets.filter((w) => w.id !== id),
    playlists: library.playlists.map((p) => (p.pages.some(uses) ? { ...p, pages: p.pages.flatMap(without) } : p)),
    devices: library.devices.map((d) => (d.show?.kind === "widget" && d.show.id === id ? { ...d, show: null } : d)),
  };
}

export function savePlaylist(library: Library, playlist: Playlist): Library {
  const next = check(playlistSchema, playlist, "playlist");
  if (new Set(next.pages.map((p) => p.id)).size !== next.pages.length) throw new Error("Invalid playlist: two pages share an id");
  const known = new Set(library.widgets.map((w) => w.id));
  if (next.pages.some((page) => page.cells.some((cell) => cell && !known.has(cell.widgetId)))) {
    throw new Error("Invalid playlist: it uses a widget that no longer exists");
  }
  return { ...library, playlists: upsert(library.playlists, next) };
}

export function deletePlaylist(library: Library, id: string): Library {
  if (!library.playlists.some((p) => p.id === id)) return library;
  return {
    ...library,
    playlists: library.playlists.filter((p) => p.id !== id),
    devices: library.devices.map((d) => (d.show?.kind === "playlist" && d.show.id === id ? { ...d, show: null } : d)),
  };
}

export function saveSettings(library: Library, settings: Settings): Library {
  const next = check(settingsSchema, settings, "settings");
  if (next.timeZone !== null) {
    // A zone the renderer cannot format would break every clock.
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: next.timeZone });
    } catch {
      throw new Error("Invalid settings: unknown time zone");
    }
  }
  return { ...library, settings: next };
}

export function addDevice(library: Library, device: Device): Library {
  return { ...library, devices: upsert(library.devices, check(deviceSchema, device, "display")) };
}

function findDevice(library: Library, id: string): Device {
  const device = library.devices.find((d) => d.id === id);
  if (!device) throw new Error("That display is not paired");
  return device;
}

export function updateDevice(library: Library, id: string, patch: DevicePatch): Library {
  const { name, brightness, show } = patch;
  const next = { ...findDevice(library, id) };
  if (name !== undefined) next.name = name;
  if (brightness !== undefined) next.brightness = brightness;
  if (show !== undefined) next.show = show;
  const choices = show?.kind === "widget" ? library.widgets : library.playlists;
  if (show && !choices.some(({ id }) => id === show.id)) throw new Error(`That ${show.kind} no longer exists`);
  return addDevice(library, next);
}

export function removeDevice(library: Library, id: string): Library {
  if (!library.devices.some((d) => d.id === id)) return library;
  return { ...library, devices: library.devices.filter((d) => d.id !== id) };
}

/** `base`, numbered if another display already has that name. */
export function uniqueName(library: Library, base: string): string {
  const root = base.trim().slice(0, 56) || "Display";
  const taken = new Set(library.devices.map((d) => d.name));
  let name = root;
  for (let n = 2; taken.has(name); n++) name = `${root} ${n}`;
  return name;
}
