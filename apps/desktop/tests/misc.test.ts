import { describe, expect, it, vi } from "vitest";
import { buildCsp } from "../electron/csp.ts";
import { createRenderQueue } from "../electron/renderQueue.ts";
import { DEFAULT_SIZE, restoreBounds } from "../electron/windowState.ts";
import { improvMessage } from "../renderer/improvText.ts";

const job = { panel: { w: 2, h: 1, round: false, mono: false } } as Parameters<ReturnType<typeof createRenderQueue>["render"]>[0];

describe("render queue", () => {
  it("matches replies by id and checks the size", async () => {
    const sent: number[] = [];
    const queue = createRenderQueue({ send: (id) => sent.push(id), reset: vi.fn() });
    const first = queue.render(job);
    const second = queue.render(job);
    queue.reply({ id: sent[1]!, rgba: new Uint8ClampedArray(8).fill(2) });
    queue.reply({ id: sent[0]!, rgba: new Uint8ClampedArray(4) });
    queue.reply({ id: 99, error: "stray" });
    expect((await second)[0]).toBe(2);
    await expect(first).rejects.toThrow("wrong size");
  });

  it("times out, fails the rest and replaces the page", async () => {
    vi.useFakeTimers();
    const reset = vi.fn();
    const queue = createRenderQueue({ send: () => undefined, reset }, 100);
    const results = Promise.allSettled([queue.render(job), queue.render(job)]);
    await vi.advanceTimersByTimeAsync(100);
    expect((await results).map((r) => r.status)).toEqual(["rejected", "rejected"]);
    expect(reset).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});

describe("render queue after a crash", () => {
  it("sends each job to a new page once, then gives up", async () => {
    const sent: number[] = [];
    const queue = createRenderQueue({ send: (id) => sent.push(id), reset: vi.fn() });
    const frame = queue.render(job);
    queue.retry();
    queue.retry();
    expect(sent).toEqual([sent[0], sent[0]]);
    await expect(frame).rejects.toThrow("stopped");
  });
});

describe("window bounds", () => {
  const areas = [{ x: 0, y: 0, width: 1920, height: 1080 }];
  it("restores a visible place and drops one that is off every screen", () => {
    const saved = { x: 100, y: 50, width: 1000, height: 700 };
    expect(restoreBounds(saved, areas)).toEqual(saved);
    expect(restoreBounds({ ...saved, x: 5000 }, areas)).toEqual({ width: 1000, height: 700 });
    expect(restoreBounds(null, areas)).toEqual(DEFAULT_SIZE);
  });
});

describe("messages and policy", () => {
  it("explains Improv errors", () => {
    expect(improvMessage("UNABLE_TO_CONNECT")).toContain("password");
    expect(improvMessage(new Error("Improv Wi-Fi Serial not detected"))).toContain("No display answered");
  });

  it("allows no network and no inline script in the built app", () => {
    expect(buildCsp()).toContain("connect-src 'none'");
    expect(buildCsp()).toContain("script-src 'self';");
    expect(buildCsp()).not.toContain("http");
  });
});
