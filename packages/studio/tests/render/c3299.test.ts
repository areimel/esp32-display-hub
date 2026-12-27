import { defaultWidget, type WidgetOf } from "@display-hub/core";
import { describe, expect, it, vi } from "vitest";
import type { Box } from "../../src/render/index.ts";
import { layoutFor, PLATE } from "../../src/render/widgets/clock/replicas/c3299/layout.ts";
import { PANELS, render } from "./harness.ts";

const BOXES = [[32, 32], [60, 40], [64, 40], [110, 60], [800, 60], [60, 480], [70, 70], [90, 90], [100, 130], [120, 120], [150, 150], [160, 120], [200, 60], [240, 135], [240, 240], [320, 170], [320, 240], [170, 320], [329, 329], [466, 466], [800, 480]] as const;

describe("layout", () => {
  it.each(BOXES)("stays inside a %ix%i box", (w, h) => {
    const box: Box = { x: 7, y: 11, w, h };
    const l = layoutFor(box, true);
    const d = l.dial;
    const plate = d && { x: d.cx - d.r * PLATE, y: d.cy - d.r * PLATE, w: d.r * PLATE * 2, h: d.r * PLATE * 2 };
    for (const b of [l.time, l.date, l.status, l.map, plate]) {
      if (!b) continue;
      expect(Math.min(b.w, b.h)).toBeGreaterThan(0);
      expect(b.x).toBeGreaterThanOrEqual(box.x);
      expect(b.y).toBeGreaterThanOrEqual(box.y);
      expect(b.x + b.w).toBeLessThanOrEqual(box.x + w);
      expect(b.y + b.h).toBeLessThanOrEqual(box.y + h);
    }
  });
  it("keeps only the time in a tiny box", () => {
    for (const [w, h] of [[32, 32], [64, 40]] as const) {
      expect(Object.keys(layoutFor({ x: 0, y: 0, w, h }, true))).toEqual(["time"]);
    }
  });
  it("has every part at 240x240", () => {
    const l = layoutFor({ x: 0, y: 0, w: 240, h: 240 }, true);
    expect(Object.keys(l).sort()).toEqual(["badge", "brand", "date", "dial", "foot", "map", "side", "status", "time", "title"]);
  });
});

describe("face", () => {
  const panel = PANELS["240x240"]!;
  const frame = (second: number, options: Partial<WidgetOf<"clock">> = {}, mono = false) => {
    const errors = vi.spyOn(console, "error");
    const cell = { ...defaultWidget("clock"), face: "c3299" as const, ...options };
    const screen = { id: "c", name: "c", layout: "full" as const, theme: "dark" as const, cells: [cell] };
    const canvas = render({ screen, panel: { ...panel, mono }, now: Date.UTC(2026, 11, 23, 15, 38, second) });
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    return canvas;
  };
  const data = (...args: Parameters<typeof frame>): string => frame(...args).toDataURL("image/png");
  /** The pixels of the dial. */
  const dialPixels = (options: Partial<WidgetOf<"clock">>): string => {
    const { cx, cy, r } = layoutFor({ x: 0, y: 0, w: 240, h: 240 }, true).dial!;
    const side = Math.floor(r * 2);
    return frame(1, options).getContext("2d").getImageData(Math.ceil(cx - r), Math.ceil(cy - r), side, side).data.join();
  };

  it("changes each second, but not on e-ink", () => {
    expect(data(1)).not.toBe(data(2));
    expect(data(1, {}, true)).toBe(data(2, {}, true));
  });
  it("leaves the date blank when the date is off", () => {
    expect(data(1, { showDate: false })).not.toBe(data(1));
  });
  it("shows the city when world time is on, and keeps the dial on home time", () => {
    expect(data(1, { worldTime: true })).not.toBe(data(1));
    expect(dialPixels({ worldTime: true })).toBe(dialPixels({}));
  });
});
