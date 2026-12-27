import { defaultWidget } from "@display-hub/core";
import { describe, expect, it, vi } from "vitest";
import type { Box } from "../../src/render/index.ts";
import { layoutFor, type Layout } from "../../src/render/widgets/clock/replicas/c3437/layout.ts";
import { PANELS, render } from "./harness.ts";

const BOXES = [[32, 32], [60, 40], [64, 40], [60, 60], [110, 60], [200, 60], [800, 60], [60, 200], [60, 480], [100, 130], [120, 120], [160, 120], [240, 135], [240, 240], [320, 170], [320, 240], [170, 320], [329, 329], [800, 480]] as const;

const rects = (l: Layout): Box[] => [l.lcd, l.time, l.day, l.map, ...l.status, ...l.rules].filter((b) => b !== undefined);

describe("layout", () => {
  it.each(BOXES)("stays on whole pixels inside a %ix%i box", (w, h) => {
    const box: Box = { x: 7, y: 11, w, h };
    const l = layoutFor(box);
    for (const b of rects(l)) {
      expect([b.x, b.y, b.w, b.h].every(Number.isInteger)).toBe(true);
      expect(Math.min(b.w, b.h)).toBeGreaterThan(0);
      expect(b.x).toBeGreaterThanOrEqual(box.x);
      expect(b.y).toBeGreaterThanOrEqual(box.y);
      expect(b.x + b.w).toBeLessThanOrEqual(box.x + w);
      expect(b.y + b.h).toBeLessThanOrEqual(box.y + h);
    }
    for (const s of [l.name, l.title, l.brand]) {
      if (!s) continue;
      expect(s.x0).toBeGreaterThanOrEqual(box.x);
      expect(s.x1).toBeLessThanOrEqual(box.x + w);
      expect(s.cy - s.cap / 2).toBeGreaterThanOrEqual(box.y);
      expect(s.cy + s.cap / 2).toBeLessThanOrEqual(box.y + h);
    }
  });
  it("has every part on the main panel", () => {
    const l = layoutFor({ x: 0, y: 0, w: 240, h: 240 });
    expect(l.status).toHaveLength(3);
    for (const part of [l.map, l.day, l.name, l.title, l.brand, l.side]) expect(part).toBeDefined();
  });
  it("keeps only the time in a tiny box", () => {
    for (const [w, h] of [[32, 32], [64, 40]] as const) {
      const l = layoutFor({ x: 0, y: 0, w, h });
      expect(l.status).toEqual([]);
      expect([l.day, l.map, l.name, l.title, l.brand, l.side]).toEqual(Array(6).fill(undefined));
    }
  });
});

describe("face", () => {
  const panel = PANELS["240x240"]!;
  const frame = (second: number, { showDate = true, mono = false, worldTime = false } = {}): string => {
    const errors = vi.spyOn(console, "error");
    const cells = [{ ...defaultWidget("clock"), face: "c3437" as const, showDate, worldTime }];
    const screen = { id: "c", name: "c", layout: "full" as const, theme: "dark" as const, cells };
    const data = render({ screen, panel: { ...panel, mono }, now: Date.UTC(2026, 11, 23, 15, 38, second) }).toDataURL("image/png");
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    return data;
  };
  it("changes each second, but not on e-ink", () => {
    expect(frame(1)).not.toBe(frame(2));
    expect(frame(1, { mono: true })).toBe(frame(2, { mono: true }));
  });
  it("drops the weekday and date when the date is off", () => {
    expect(frame(1, { showDate: false })).not.toBe(frame(1));
  });
  it("shows the city with world time on", () => {
    expect(frame(1, { worldTime: true })).not.toBe(frame(1));
    expect(frame(1, { worldTime: true, showDate: false })).not.toBe(frame(1, { showDate: false }));
  });
});
