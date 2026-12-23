import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as edits from "../../src/engine/edits.ts";
import { Store } from "../../src/engine/store.ts";
import { device, FakePlatform, library, screen, wait } from "./fakes.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("edits", () => {
  it("cascades deletes", () => {
    const start = library([device("d1")]);
    const noScreen = edits.deleteScreen(start, "a");
    expect(noScreen.playlists.map((p) => p.items.map((i) => i.screenId))).toEqual([["b"], ["c"]]);
    expect(edits.deletePlaylist(start, "p1").devices[0]?.playlistId).toBeNull();
    expect(edits.deleteScreen(start, "nope")).toBe(start);
  });

  it("rejects bad input with a readable message", () => {
    const start = library([device("d1")]);
    expect(() => edits.saveScreen(start, { ...screen("x"), name: "" })).toThrow(/Invalid screen \(name\)/);
    expect(() => edits.updateDevice(start, "d1", { playlistId: "gone" })).toThrow("That playlist no longer exists");
    expect(() => edits.updateDevice(start, "zz", {})).toThrow("not paired");
    expect(() => edits.saveSettings(start, { ...start.settings, timeZone: "Nowhere/At_All" })).toThrow("time zone");
  });

  it("numbers repeated names", () => {
    expect(edits.uniqueName(library([device("Lamp")]), "Lamp")).toBe("Lamp 2");
  });
});

describe("store", () => {
  it("keeps a corrupt document until the user changes something, and logs no location", async () => {
    const platform = new FakePlatform();
    platform.stored = { version: 9, settings: { location: { name: "Secretville", lat: 12.5, lon: 1 } } };
    const store = new Store(platform, library());
    await store.load();
    await store.flush();
    expect(store.library).toEqual(library());
    expect(platform.saves).toHaveLength(0);
    expect(platform.logs.join()).toContain("\"version\":9");
    expect(platform.logs.join()).not.toContain("Secretville");
  });

  it("debounces saves and flushes on demand", async () => {
    const platform = new FakePlatform();
    const store = new Store(platform, library());
    await store.load();
    store.update((l) => edits.deleteScreen(l, "a"));
    store.update((l) => edits.deleteScreen(l, "b"));
    expect(platform.saves).toHaveLength(0);
    await wait(1_000);
    expect(platform.saves).toHaveLength(1);
    store.update((l) => edits.deleteScreen(l, "c"));
    await store.flush();
    expect(platform.saves.at(-1)?.screens).toEqual([]);
  });
});
