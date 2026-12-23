import { describe, expect, it, vi } from "vitest";
import { librarySchema, type HubState } from "@display-hub/core";
import { createMockApi, MOCK_PAIR_CODE } from "@/dev/mockApi";

const target = { host: "192.168.1.57", port: 7780 };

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
    const playlist = state.library.playlists.find((p) => p.id === desk!.playlistId)!;
    expect(state.status[desk!.id]!.itemIndex).toBe(playlist.items.length - 1);
    expect(state.status[desk!.id]!.screenId).toBe(playlist.items.at(-1)!.screenId);
  });

  it("drops a deleted playlist from displays and rejects a bad name", async () => {
    const api = createMockApi();
    const [desk] = (await api.getState()).library.devices;
    await expect(api.updateDevice(desk!.id, { name: " " })).rejects.toThrow(/name/);
    await api.deletePlaylist(desk!.playlistId!);
    const state = await api.getState();
    expect(state.library.devices[0]!.playlistId).toBeNull();
    expect(state.status[desk!.id]!.screenId).toBeNull();
  });
});
