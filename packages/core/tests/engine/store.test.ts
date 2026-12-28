import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as edits from "../../src/engine/edits.ts";
import { Store } from "../../src/engine/store.ts";
import { FakePlatform, library, wait } from "./fakes.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("store", () => {
  it("keeps a corrupt document until the user changes something, and logs no location", async () => {
    const platform = new FakePlatform();
    platform.stored = { version: 9, settings: { location: { name: "Secretville", lat: 12.5, lon: 1 } } };
    const store = new Store(platform, library());
    await store.load();
    await store.flush();
    expect(store.library).toEqual(library());
    expect(platform.saves).toHaveLength(0);
    expect(platform.logs.join()).toContain("version (");
    expect(platform.logs.join()).not.toContain("Secretville");
  });

  it("debounces saves and flushes on demand", async () => {
    const platform = new FakePlatform();
    const store = new Store(platform, library());
    await store.load();
    store.update((l) => edits.deleteWidget(l, "a"));
    store.update((l) => edits.deleteWidget(l, "b"));
    expect(platform.saves).toHaveLength(0);
    await wait(1_000);
    expect(platform.saves).toHaveLength(1);
    store.update((l) => edits.deleteWidget(l, "c"));
    await store.flush();
    expect(platform.saves.at(-1)?.widgets).toEqual([]);
  });

  it("migrates a version 1 document", async () => {
    const platform = new FakePlatform();
    platform.stored = {
      version: 1,
      screens: [{ id: "s", name: "Today", layout: "full", theme: "light", cells: [{ type: "date" }] }],
      playlists: [{ id: "p", name: "P", items: [{ id: "i", screenId: "s", seconds: 30 }] }],
      devices: [],
      settings: {},
    };
    const store = new Store(platform, library());
    await store.load();
    expect(platform.logs).toEqual([]);
    expect(store.library).toMatchObject({
      version: 2,
      widgets: [{ id: "s", name: "Today", widget: { type: "date" } }],
      playlists: [{ id: "p", pages: [{ id: "i", seconds: 30, cells: [{ widgetId: "s", theme: "light" }] }] }],
    });
  });
});
