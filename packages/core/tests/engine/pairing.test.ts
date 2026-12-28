import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HubState } from "../../src/api.ts";
import { CODE, FakePlatform, library, startHub, TOKEN, wait } from "./fakes.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function fresh() {
  const platform = new FakePlatform();
  const display = platform.add("d1");
  display.token = null;
  platform.tokens = {};
  const hub = await startHub(platform);
  const start = async () => {
    const result = hub.startPairing({ host: display.host, port: 7780 });
    await wait(5);
    return result;
  };
  return { platform, display, hub, start };
}

describe("pairing", () => {
  it("lists unpaired displays, probing each address once", async () => {
    const { platform, display, hub } = await fresh();
    platform.announce([display]);
    await wait();
    platform.announce([display]);
    await wait();
    expect(display.connections).toBe(1);
    expect((await hub.getState()).found).toMatchObject([{ id: "d1", model: "fake", paired: false, panel: { w: 32 } }]);
  });

  it("notices when a display paired elsewhere has been reset", async () => {
    const { platform, display, hub } = await fresh();
    display.token = "f".repeat(32);
    platform.announce([display]);
    await wait();
    expect((await hub.getState()).found).toMatchObject([{ id: "d1", paired: true }]);
    display.token = null;
    await wait(31_000);
    expect((await hub.getState()).found).toMatchObject([{ id: "d1", paired: false }]);
  });

  it("adds the display, saves its token and starts playing", async () => {
    const { platform, display, hub, start } = await fresh();
    platform.announce([display]);
    await wait();
    const states: HubState[] = [];
    hub.subscribe((state) => states.push(state));
    expect(await start()).toEqual({ ok: true, expires: 60 });
    const result = await hub.finishPairing(CODE);
    await wait();
    expect(result).toMatchObject({ ok: true, device: { id: "d1", name: "fake", show: { kind: "playlist", id: "p1" }, host: "d1.local" } });
    expect(platform.tokens).toEqual({ d1: TOKEN });
    expect(states.at(-1)?.found).toEqual([]);
    expect(states.at(-1)?.status.d1?.link).toBe("online");
    expect(display.frames).toBe(1);
    expect(platform.logs.join()).not.toContain(TOKEN);
  });

  it("allows retrying a wrong code until the third", async () => {
    const { hub, start } = await fresh();
    await start();
    expect(await hub.finishPairing("000000")).toMatchObject({ ok: false, retry: true });
    expect(await hub.finishPairing("12")).toMatchObject({ ok: false, retry: true });
    expect(await hub.finishPairing("000000")).toMatchObject({ ok: false, retry: true });
    expect(await hub.finishPairing("000000")).toMatchObject({ ok: false, retry: false });
    expect(await hub.finishPairing(CODE)).toMatchObject({ ok: false, retry: false });
  });

  it("explains refusals and cancellation", async () => {
    const { display, hub, start } = await fresh();
    display.token = TOKEN;
    expect(await start()).toMatchObject({ ok: false, message: expect.stringContaining("another app") });
    display.token = null;
    await start();
    await hub.cancelPairing();
    expect(await hub.finishPairing(CODE)).toMatchObject({ ok: false, retry: false });
    display.down = true;
    expect(await start()).toMatchObject({ ok: false });
  });

  it("starts from the defaults and saves only after a change", async () => {
    const { platform, hub } = await fresh();
    expect((await hub.getState()).library).toEqual(library());
    await hub.stop();
    expect(platform.saves).toHaveLength(0);
  });
});
