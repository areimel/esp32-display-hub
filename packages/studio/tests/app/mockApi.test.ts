import { describe, expect, it, vi } from "vitest";
import { defaultWidget, librarySchema, type Device, type HubState } from "@display-hub/core";
import { createMockApi, MOCK_PAIR_CODE } from "@/dev/mockApi";

const target = { host: "192.168.1.57", port: 7780 };
const playlistOf = (device: Device): string => {
  if (device.show?.kind !== "playlist") throw new Error(`${device.name} has no playlist`);
  return device.show.id;
};

describe("mock hub", () => {
  it("starts with a valid library, three displays and data", async () => {
    const state = await createMockApi().getState();
    expect(librarySchema.safeParse(state.library).success).toBe(true);
    expect(state.library.devices).toHaveLength(3);
    expect(state.found.some((f) => !f.paired)).toBe(true);
    expect(state.data.weather?.state).toBe("ok");
    expect(Object.keys(state.data.news).length).toBeGreaterThan(0);
  });

  it("pairs with the right code and tells subscribers", async () => {
    const api = createMockApi();
    const listener = vi.fn<(s: HubState) => void>();
    api.subscribe(listener);
    expect(await api.startPairing(target)).toMatchObject({ ok: true });
    expect(await api.finishPairing("000000")).toMatchObject({ ok: false, retry: true });
    expect(await api.finishPairing(MOCK_PAIR_CODE)).toMatchObject({ ok: true });
    const state = listener.mock.lastCall![0];
    expect(state.library.devices).toHaveLength(4);
    expect(state.found.map((f) => f.host)).not.toContain(target.host);
  });

  it("refuses a display paired elsewhere, and a code after cancelling", async () => {
    const api = createMockApi();
    expect(await api.startPairing({ host: "192.168.1.63", port: 7780 })).toMatchObject({ ok: false });
    await api.startPairing(target);
    await api.cancelPairing();
    expect(await api.finishPairing(MOCK_PAIR_CODE)).toMatchObject({ ok: false, retry: false });
  });

  it("steps through a playlist and wraps", async () => {
    const api = createMockApi();
    const [desk] = (await api.getState()).library.devices;
    await api.stepDevice(desk!.id, -1);
    const state = await api.getState();
    const { pages } = state.library.playlists.find((p) => p.id === playlistOf(desk!))!;
    expect(state.status[desk!.id]).toMatchObject({ pageIndex: pages.length - 1, pageId: pages.at(-1)!.id });
  });

  it("drops a deleted playlist from displays and rejects a bad name", async () => {
    const api = createMockApi();
    const [desk] = (await api.getState()).library.devices;
    await expect(api.updateDevice(desk!.id, { name: " " })).rejects.toThrow(/name/);
    await api.deletePlaylist(playlistOf(desk!));
    const state = await api.getState();
    expect(state.library.devices[0]!.show).toBeNull();
    expect(state.status[desk!.id]!.pageId).toBeNull();
  });

  it("saves a widget, and keeps its options object when only the name changes", async () => {
    const api = createMockApi();
    const [first] = (await api.getState()).library.widgets;
    await api.saveWidget({ ...first!, name: "Renamed", widget: { ...first!.widget } });
    await api.saveWidget({ id: "new", name: "Note", widget: defaultWidget("text") });
    const { widgets } = (await api.getState()).library;
    expect(widgets[0]!.name).toBe("Renamed");
    expect(widgets[0]!.widget).toBe(first!.widget);
    expect(widgets.at(-1)!.id).toBe("new");
  });

  it("empties a deleted widget's cells and blanks the display showing it", async () => {
    const api = createMockApi();
    const [, hall] = (await api.getState()).library.devices;
    const id = hall!.show!.id;
    await api.saveWidget({ id: "note", name: "Note", widget: defaultWidget("text") });
    const cell = (widgetId: string) => ({ widgetId, theme: "dark" as const });
    await api.savePlaylist({
      id: "mix", name: "Mix", pages: [
        { id: "both", layout: "columns", seconds: 30, cells: [cell(id), cell("note")] },
        { id: "alone", layout: "full", seconds: 30, cells: [cell(id)] },
      ],
    });
    await api.deleteWidget(id);
    const { library } = await api.getState();
    expect(library.devices[1]!.show).toBeNull();
    expect(library.widgets.some((w) => w.id === id)).toBe(false);
    expect(library.playlists.find((p) => p.id === "mix")!.pages).toEqual([
      { id: "both", layout: "columns", seconds: 30, cells: [null, cell("note")] },
    ]);
  });

  it("sets what a display shows and refuses something that is not there", async () => {
    const api = createMockApi();
    const [desk] = (await api.getState()).library.devices;
    const [widget] = (await api.getState()).library.widgets;
    const show = { kind: "widget" as const, id: widget!.id, theme: "light" as const };
    await api.updateDevice(desk!.id, { show });
    const state = await api.getState();
    expect(state.library.devices[0]!.show).toEqual(show);
    expect(state.status[desk!.id]).toMatchObject({ pageId: null, pageIndex: 0 });
    await expect(api.updateDevice(desk!.id, { show: { kind: "playlist", id: "gone" } })).rejects.toThrow(/no longer/);
  });

  it("applies the engine's checks to what is saved", async () => {
    const api = createMockApi();
    const { settings, playlists } = (await api.getState()).library;
    await expect(api.saveSettings({ ...settings, timeZone: "Nowhere/At_All" })).rejects.toThrow("time zone");
    const [first] = playlists;
    await expect(api.savePlaylist({ ...first!, pages: [first!.pages[0]!, first!.pages[0]!] })).rejects.toThrow("share an id");
  });
});
