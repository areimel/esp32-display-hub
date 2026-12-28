import type { Device, Library, Panel, Playlist, Settings } from "./model/library.ts";
import type { SavedWidget } from "./model/widget.ts";
import type { Place, WidgetData } from "./data/types.ts";

/** A display seen on the network that this app has not paired with. */
export interface FoundDevice { id: string; name: string; model: string; host: string; port: number; panel: Panel; paired: boolean }

export type LinkState = "offline" | "connecting" | "online" | "rejected"; // rejected: the display no longer accepts our token
export interface DeviceStatus {
  link: LinkState;
  /** Playlist page on the display now, and its place among all the pages; null and 0 without a playlist. */
  pageId: string | null;
  pageIndex: number;
  battery: number | null;
  charging: boolean;
  rssi: number | null;
  error: string | null;
}

export interface HubState {
  library: Library;
  found: FoundDevice[];
  /** Keyed by device id. */
  status: Record<string, DeviceStatus>;
  data: WidgetData;
}

export type PairStart = { ok: true; expires: number } | { ok: false; message: string };
export type PairFinish = { ok: true; device: Device } | { ok: false; message: string; retry: boolean };

/**
 * What the studio needs from the app behind it. The desktop app answers over IPC; the engine
 * itself implements it in-process. Every call that can fail rejects with a readable message.
 */
export interface HubApi {
  getState(): Promise<HubState>;
  /** Called with the full state after every change. Returns an unsubscribe function. */
  subscribe(listener: (state: HubState) => void): () => void;

  saveWidget(widget: SavedWidget): Promise<void>; // add or replace by id
  deleteWidget(id: string): Promise<void>; // also empties its cells, drops pages left empty and blanks displays showing it
  savePlaylist(playlist: Playlist): Promise<void>;
  deletePlaylist(id: string): Promise<void>; // devices playing it are left with nothing to show
  saveSettings(settings: Settings): Promise<void>;
  updateDevice(id: string, patch: Partial<Pick<Device, "name" | "brightness" | "show">>): Promise<void>;

  /** Ask a display (found by mDNS, or typed as an address) to show its pairing code. */
  startPairing(target: { host: string; port: number }): Promise<PairStart>;
  finishPairing(code: string): Promise<PairFinish>;
  cancelPairing(): Promise<void>;
  removeDevice(id: string): Promise<void>; // unpairs it when it is online
  identifyDevice(id: string): Promise<void>;
  /** Move a display through its playlist by hand. */
  stepDevice(id: string, by: 1 | -1): Promise<void>;

  searchPlaces(query: string): Promise<Place[]>;
  refreshData(): Promise<void>;
}
