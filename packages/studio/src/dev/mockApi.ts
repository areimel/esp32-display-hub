import {
  defaultWidget, deviceSchema, playlistSchema, screenSchema, settingsSchema,
  type Device, type DeviceStatus, type HubApi, type HubState, type Library, type WidgetData,
} from "@display-hub/core";
import { starterLibrary } from "@/render";
import { mockDevice, mockDevices, mockFound, mockNews, mockPlaces, mockWeather, offlineStatus, onlineStatus } from "./mockData";

export const MOCK_PAIR_CODE = "123456";
const CODE_SECONDS = 120;

const upsert = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

/** Fills in sample data for whatever the library shows. */
function sampleData(library: Library): WidgetData {
  const now = Date.now();
  const { location, units } = library.settings;
  const feeds = [defaultWidget("news").feedUrl];
  for (const screen of library.screens) for (const cell of screen.cells) if (cell?.type === "news") feeds.push(cell.feedUrl);
  return {
    weather: location ? { state: "ok", value: mockWeather(location.name, units, now) } : null,
    news: Object.fromEntries(feeds.map((url) => [url, { state: "ok", value: mockNews(now) }])),
  };
}

/** The first screen a playlist would show, or the one at `index`. */
function statusAt(library: Library, device: Device, index: number, base: DeviceStatus): DeviceStatus {
  const items = library.playlists.find((p) => p.id === device.playlistId)?.items ?? [];
  const itemIndex = items.length ? ((index % items.length) + items.length) % items.length : 0;
  return { ...base, itemIndex, screenId: base.link === "online" ? (items[itemIndex]?.screenId ?? null) : null };
}

/** An in-memory hub with sample displays. Nothing leaves the page. */
export function createMockApi(): HubApi {
  const starter = starterLibrary();
  const base: Library = {
    ...starter,
    devices: [],
    settings: { ...starter.settings, location: starter.settings.location ?? mockPlaces[0]! },
  };
  base.devices = mockDevices(base.playlists.map((p) => p.id));
  const [desk, hall, eink] = base.devices as [Device, Device, Device];
  let state: HubState = {
    library: base,
    found: mockFound(),
    status: {
      [desk.id]: statusAt(base, desk, 0, onlineStatus(null)),
      [hall.id]: statusAt(base, hall, 0, onlineStatus(null, { battery: 76, charging: true, rssi: -67 })),
      [eink.id]: offlineStatus({ battery: 41 }),
    },
    data: sampleData(base),
  };
  const listeners = new Set<(s: HubState) => void>();
  let pairing: { host: string; port: number; until: number } | null = null;

  const publish = (next: Partial<HubState>) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener(state));
  };
  /** Saves a library and brings every display's status in line with it. */
  const commit = (library: Library) => {
    const status = Object.fromEntries(library.devices.map((d) => {
      const current = state.status[d.id] ?? onlineStatus(null);
      return [d.id, statusAt(library, d, current.itemIndex, current)];
    }));
    publish({ library, status, data: sampleData(library) });
  };
  const find = (id: string): Device => {
    const device = state.library.devices.find((d) => d.id === id);
    if (!device) throw new Error("That display is not paired");
    return device;
  };
  const lib = () => state.library;

  return {
    getState: async () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async saveScreen(screen) {
      commit({ ...lib(), screens: upsert(lib().screens, screenSchema.parse(screen)) });
    },
    async deleteScreen(id) {
      commit({
        ...lib(),
        screens: lib().screens.filter((s) => s.id !== id),
        playlists: lib().playlists.map((p) => ({ ...p, items: p.items.filter((i) => i.screenId !== id) })),
      });
    },
    async savePlaylist(playlist) {
      commit({ ...lib(), playlists: upsert(lib().playlists, playlistSchema.parse(playlist)) });
    },
    async deletePlaylist(id) {
      commit({
        ...lib(),
        playlists: lib().playlists.filter((p) => p.id !== id),
        devices: lib().devices.map((d) => (d.playlistId === id ? { ...d, playlistId: null } : d)),
      });
    },
    async saveSettings(settings) {
      commit({ ...lib(), settings: settingsSchema.parse(settings) });
    },
    async updateDevice(id, patch) {
      const parsed = deviceSchema.safeParse({ ...find(id), ...patch });
      if (!parsed.success) throw new Error("A display needs a name of 1 to 60 characters");
      commit({ ...lib(), devices: upsert(lib().devices, parsed.data) });
    },
    async startPairing({ host, port }) {
      const found = state.found.find((f) => f.host === host && f.port === port);
      if (found?.paired) return { ok: false, message: "This display is already paired with another app." };
      pairing = { host, port, until: Date.now() + CODE_SECONDS * 1000 };
      return { ok: true, expires: CODE_SECONDS };
    },
    async finishPairing(code) {
      if (!pairing || Date.now() > pairing.until) return { ok: false, message: "The code has expired.", retry: false };
      if (code !== MOCK_PAIR_CODE) return { ok: false, message: "That code does not match. Check the display and try again.", retry: true };
      const { host, port } = pairing;
      pairing = null;
      const found = state.found.find((f) => f.host === host && f.port === port);
      const device: Device = {
        ...mockDevice(found?.id ?? `manual-${host}-${port}`, found?.model ?? "New display", found?.model ?? "Display", host,
          found?.panel ?? { w: 320, h: 170, round: false, mono: false }, null),
        port,
      };
      publish({
        found: state.found.filter((f) => f.id !== device.id),
        status: { ...state.status, [device.id]: onlineStatus(null) },
      });
      commit({ ...lib(), devices: upsert(lib().devices, device) });
      return { ok: true, device };
    },
    async cancelPairing() {
      pairing = null;
    },
    async removeDevice(id) {
      const { model, host, port, panel } = find(id);
      publish({ found: [...state.found, { id, name: `displayhub-${id.slice(-4)}`, model, host, port, panel, paired: false }] });
      commit({ ...lib(), devices: lib().devices.filter((d) => d.id !== id) });
    },
    async identifyDevice(id) {
      if (state.status[id]?.link !== "online") throw new Error(`${find(id).name} is offline`);
    },
    async stepDevice(id, by) {
      const device = find(id);
      const current = state.status[id];
      if (current?.link !== "online") throw new Error(`${device.name} is offline`);
      publish({ status: { ...state.status, [id]: statusAt(lib(), device, current.itemIndex + by, current) } });
    },
    async searchPlaces(query) {
      const needle = query.trim().toLowerCase();
      return needle ? mockPlaces.filter((p) => `${p.name} ${p.region}`.toLowerCase().includes(needle)) : [];
    },
    async refreshData() {
      publish({ data: sampleData(lib()) });
    },
  };
}
