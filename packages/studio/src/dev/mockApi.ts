import {
  defaultWidget, deviceSchema, isPlayable, playlistSchema, sameValue, savedWidgetSchema, settingsSchema,
  type Device, type DeviceStatus, type HubApi, type HubState, type Library, type Page, type WidgetData,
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
  for (const { widget } of library.widgets) if (widget.type === "news") feeds.push(widget.feedUrl);
  return {
    weather: location ? { state: "ok", value: mockWeather(location.name, units, now) } : null,
    news: Object.fromEntries(feeds.map((url) => [url, { state: "ok", value: mockNews(now) }])),
  };
}

/** Where a display is in its playlist, moved `by` pages that have something on them. */
function statusAt(library: Library, device: Device, base: DeviceStatus, by = 0): DeviceStatus {
  const { show } = device;
  const pages = show?.kind === "playlist" ? (library.playlists.find((p) => p.id === show.id)?.pages ?? []) : [];
  const playable = pages.filter(isPlayable);
  if (!playable.length) return { ...base, pageId: null, pageIndex: 0 };
  const at = Math.max(0, playable.findIndex((p) => p.id === base.pageId));
  const page = playable[(((at + by) % playable.length) + playable.length) % playable.length]!;
  return { ...base, pageId: base.link === "online" ? page.id : null, pageIndex: pages.indexOf(page) };
}

/** The same edit the engine makes: cells empty, pages left empty go, displays showing it go blank. */
function withoutWidget(library: Library, id: string): Library {
  const uses = (page: Page) => page.cells.some((cell) => cell?.widgetId === id);
  const clear = (page: Page): Page[] => {
    if (!uses(page)) return [page];
    const next = { ...page, cells: page.cells.map((cell) => (cell?.widgetId === id ? null : cell)) };
    return isPlayable(next) ? [next] : [];
  };
  return {
    ...library,
    widgets: library.widgets.filter((w) => w.id !== id),
    playlists: library.playlists.map((p) => (p.pages.some(uses) ? { ...p, pages: p.pages.flatMap(clear) } : p)),
    devices: library.devices.map((d) => (d.show?.kind === "widget" && d.show.id === id ? { ...d, show: null } : d)),
  };
}

/** An in-memory hub with sample displays. Nothing leaves the page. */
export function createMockApi(): HubApi {
  const starter = starterLibrary();
  const base: Library = {
    ...starter,
    devices: [],
    settings: { ...starter.settings, location: starter.settings.location ?? mockPlaces[0]! },
  };
  base.devices = mockDevices(base);
  const [desk, hall, eink] = base.devices as [Device, Device, Device];
  let state: HubState = {
    library: base,
    found: mockFound(),
    status: {
      [desk.id]: statusAt(base, desk, onlineStatus()),
      [hall.id]: statusAt(base, hall, onlineStatus({ battery: 76, charging: true, rssi: -67 })),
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
    const status = Object.fromEntries(library.devices.map((d) => [d.id, statusAt(library, d, state.status[d.id] ?? onlineStatus())]));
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
    async saveWidget(widget) {
      const next = savedWidgetSchema.parse(widget);
      const old = lib().widgets.find((w) => w.id === next.id)?.widget;
      // Unchanged options keep their object, as in the engine, so a rename redraws nothing.
      if (old && sameValue(old, next.widget)) next.widget = old;
      commit({ ...lib(), widgets: upsert(lib().widgets, next) });
    },
    async deleteWidget(id) {
      commit(withoutWidget(lib(), id));
    },
    async savePlaylist(playlist) {
      const next = playlistSchema.parse(playlist);
      const known = new Set(lib().widgets.map((w) => w.id));
      if (next.pages.some((page) => page.cells.some((cell) => cell && !known.has(cell.widgetId)))) {
        throw new Error("That playlist uses a widget that no longer exists");
      }
      commit({ ...lib(), playlists: upsert(lib().playlists, next) });
    },
    async deletePlaylist(id) {
      commit({
        ...lib(),
        playlists: lib().playlists.filter((p) => p.id !== id),
        devices: lib().devices.map((d) => (d.show?.kind === "playlist" && d.show.id === id ? { ...d, show: null } : d)),
      });
    },
    async saveSettings(settings) {
      commit({ ...lib(), settings: settingsSchema.parse(settings) });
    },
    async updateDevice(id, patch) {
      const parsed = deviceSchema.safeParse({ ...find(id), ...patch });
      if (!parsed.success) throw new Error("A display needs a name of 1 to 60 characters");
      const { show } = patch;
      const choices = show?.kind === "widget" ? lib().widgets : lib().playlists;
      if (show && !choices.some((c) => c.id === show.id)) throw new Error(`That ${show.kind} no longer exists`);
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
      const [first] = lib().playlists;
      const device: Device = {
        ...mockDevice(found?.id ?? `manual-${host}-${port}`, found?.model ?? "New display", found?.model ?? "Display", host,
          found?.panel ?? { w: 320, h: 170, round: false, mono: false },
          first ? { kind: "playlist", id: first.id } : null),
        port,
      };
      publish({
        found: state.found.filter((f) => f.id !== device.id),
        status: { ...state.status, [device.id]: onlineStatus() },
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
      publish({ status: { ...state.status, [id]: statusAt(lib(), device, current, by) } });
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
