import { z } from "zod";
import { deviceSchema, playlistSchema, settingsSchema, type Device, type Library, type Playlist, type Settings } from "../model/library.ts";
import { screenSchema, type Screen } from "../model/screen.ts";

// Pure edits of the library. Each returns a new document (or the same one when nothing changes)
// and throws a message fit to show.

export type DevicePatch = Partial<Pick<Device, "name" | "brightness" | "playlistId">>;

function check<T>(schema: z.ZodType<T>, value: unknown, what: string): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const path = issue?.path.join(".");
  throw new Error(`Invalid ${what}${path ? ` (${path})` : ""}: ${issue?.message ?? "not accepted"}`);
}

const upsert = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

export function saveScreen(library: Library, screen: Screen): Library {
  return { ...library, screens: upsert(library.screens, check(screenSchema, screen, "screen")) };
}

export function deleteScreen(library: Library, id: string): Library {
  if (!library.screens.some((s) => s.id === id)) return library;
  return {
    ...library,
    screens: library.screens.filter((s) => s.id !== id),
    playlists: library.playlists.map((p) =>
      p.items.some((i) => i.screenId === id) ? { ...p, items: p.items.filter((i) => i.screenId !== id) } : p,
    ),
  };
}

export function savePlaylist(library: Library, playlist: Playlist): Library {
  const next = check(playlistSchema, playlist, "playlist");
  if (new Set(next.items.map((i) => i.id)).size !== next.items.length) throw new Error("Invalid playlist: two items share an id");
  if (next.items.some((i) => !library.screens.some((s) => s.id === i.screenId))) {
    throw new Error("Invalid playlist: it uses a screen that no longer exists");
  }
  return { ...library, playlists: upsert(library.playlists, next) };
}

export function deletePlaylist(library: Library, id: string): Library {
  if (!library.playlists.some((p) => p.id === id)) return library;
  return {
    ...library,
    playlists: library.playlists.filter((p) => p.id !== id),
    devices: library.devices.map((d) => (d.playlistId === id ? { ...d, playlistId: null } : d)),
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
  const { name, brightness, playlistId } = patch;
  const next = { ...findDevice(library, id) };
  if (name !== undefined) next.name = name;
  if (brightness !== undefined) next.brightness = brightness;
  if (playlistId !== undefined) next.playlistId = playlistId;
  if (next.playlistId !== null && !library.playlists.some((p) => p.id === next.playlistId)) {
    throw new Error("That playlist no longer exists");
  }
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
