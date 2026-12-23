import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { device, FakePlatform, library, screen, startHub, wait } from "./fakes.ts";

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000_000_000 - (1_000_000_000_000 % 60_000) }));
afterEach(() => void vi.useRealTimers());

async function one(devices = [device("d1")]) {
  const platform = new FakePlatform();
  const display = platform.add("d1");
  const hub = await startHub(platform, library(devices));
  const status = async () => (await hub.getState()).status.d1!;
  return { platform, display, hub, status };
}

describe("playing", () => {
  it("connects, sets brightness, draws and advances", async () => {
    const { platform, display, status } = await one();
    expect(await status()).toMatchObject({ link: "online", screenId: "a", itemIndex: 0 });
    expect(display.brightness).toEqual([100]);
    expect(display.frames).toBe(1);
    await wait(10_000);
    expect(await status()).toMatchObject({ screenId: "b", itemIndex: 1 });
    expect(platform.shown).toEqual(["a", "b"]);
    expect(display.frames).toBe(2);
  });

  it("redraws each minute but sends nothing when unchanged", async () => {
    const single = await one();
    await single.hub.savePlaylist({ id: "p1", name: "One", items: [{ id: "i", screenId: "a", seconds: 3600 }] });
    await wait();
    const drawn = single.platform.rendered.length;
    await wait(120_000);
    expect(single.platform.rendered.length).toBe(drawn + 2);
    expect(single.display.frames).toBe(1);
  });

  it("draws nothing without a playlist", async () => {
    const { display, status } = await one([device("d1", { playlistId: null })]);
    expect(await status()).toMatchObject({ link: "online", screenId: null });
    expect(display.frames).toBe(0);
  });

  it("redraws when the shown screen changes, not when another does", async () => {
    const { platform, hub } = await one();
    await hub.saveScreen({ ...screen("c"), name: "Other" });
    await wait();
    expect(platform.shown).toEqual(["a"]);
    await hub.saveScreen({ ...screen("a"), name: "Renamed" });
    await wait();
    expect(platform.shown).toEqual(["a", "a"]);
  });

  it("steps with two buttons, one button, and by hand", async () => {
    const { display, hub, status } = await one();
    display.press(0, "single");
    expect((await status()).screenId).toBe("b");
    display.press(1, "single");
    expect((await status()).screenId).toBe("a");
    display.press(0, "double");
    expect((await status()).screenId).toBe("a");
    await hub.stepDevice("d1", -1);
    expect((await status()).screenId).toBe("b");

    display.buttons = 1;
    display.drop();
    await wait(3_000);
    const before = (await status()).screenId;
    display.press(0, "single");
    expect((await status()).screenId).not.toBe(before);
    display.press(0, "double");
    expect((await status()).screenId).toBe(before);
  });

  it("plays different playlists on two displays at once", async () => {
    const platform = new FakePlatform();
    const first = platform.add("d1");
    const second = platform.add("d2");
    const hub = await startHub(platform, library([device("d1"), device("d2", { playlistId: "p2" })]));
    const { status } = await hub.getState();
    expect([status.d1?.screenId, status.d2?.screenId]).toEqual(["a", "c"]);
    expect([first.frames, second.frames]).toEqual([1, 1]);
  });

  it("survives a failing render", async () => {
    const { platform, status, display } = await one();
    platform.renderFails = true;
    await wait(10_000);
    expect(await status()).toMatchObject({ link: "online", error: "Could not draw the screen" });
    platform.renderFails = false;
    await wait(10_000);
    expect((await status()).error).toBeNull();
    expect(display.frames).toBeGreaterThan(0);
  });

  it("keeps the status sent right behind the answer to auth", async () => {
    const platform = new FakePlatform();
    platform.add("d1").battery = 87;
    const hub = await startHub(platform, library([device("d1")]));
    expect((await hub.getState()).status.d1).toMatchObject({ link: "online", battery: 87, rssi: -50 });
  });

  it("redraws after identify", async () => {
    const { display, hub } = await one();
    await hub.identifyDevice("d1");
    await wait(4_000);
    expect(display.identified).toBe(1);
    expect(display.frames).toBe(2);
  });
});

describe("connection", () => {
  it("retries with backoff and draws nothing while offline", async () => {
    const { platform, display, status } = await one();
    display.down = true;
    display.drop();
    const drawn = platform.rendered.length;
    await wait(100_000);
    expect((await status()).link).toBe("offline");
    expect(platform.rendered).toHaveLength(drawn);
    display.down = false;
    await wait(31_000);
    expect((await status()).link).toBe("online");
  });

  it("follows a new address from discovery and saves it", async () => {
    const { platform, display, hub, status } = await one();
    display.host = "10.0.0.9";
    display.drop();
    platform.announce([display]);
    await wait(1_000);
    expect((await status()).link).toBe("online");
    expect((await hub.getState()).library.devices[0]?.host).toBe("10.0.0.9");
    expect(platform.saves.at(-1)?.devices[0]?.host).toBe("10.0.0.9");
  });

  it("refuses another display at the saved address", async () => {
    const platform = new FakePlatform();
    platform.add("other").host = "d1.local";
    platform.tokens.d1 = "x";
    const hub = await startHub(platform, library([device("d1")]));
    expect((await hub.getState()).status.d1?.error).toContain("different display");
  });

  it("stops retrying a rejected token until the user changes something", async () => {
    const platform = new FakePlatform();
    const display = platform.add("d1");
    display.token = "f".repeat(32);
    const hub = await startHub(platform, library([device("d1")]));
    await wait(120_000);
    expect((await hub.getState()).status.d1?.link).toBe("rejected");
    expect(display.connections).toBe(1);
    await hub.updateDevice("d1", { name: "Desk" });
    await wait();
    expect(display.connections).toBe(2);
  });

  it("unpairs and forgets on removal", async () => {
    const { platform, display, hub } = await one();
    await hub.removeDevice("d1");
    expect(display.unpaired).toBe(1);
    expect(platform.tokens).toEqual({});
    expect((await hub.getState()).library.devices).toEqual([]);
  });
});
