import { cityCodes, defaultWidget } from "@display-hub/core";
import { describe, expect, it, vi } from "vitest";
import type { Box } from "../../src/render/index.ts";
import { litWedges } from "../../src/render/widgets/clock/replicas/c3551/dials.ts";
import { layoutFor } from "../../src/render/widgets/clock/replicas/c3551/layout.ts";
import { lcdKnows, lcdWidth } from "../../src/render/widgets/clock/replicas/shared/segments.ts";
import { PANELS, render } from "./harness.ts";

const range = (from: number, to: number): number[] => Array.from({ length: to - from }, (_, i) => from + i);

describe("seconds wedges", () => {
  it("fill for ten seconds, then clear for ten", () => {
    expect(litWedges(41)).toEqual([0]);
    expect(litWedges(36)).toEqual(range(6, 10));
    expect(litWedges(50)).toEqual(range(0, 10));
    expect(litWedges(0)).toEqual([]);
    expect(litWedges(59)).toEqual([9]);
  });
});

const BOXES = [[32, 32], [60, 40], [64, 40], [110, 60], [800, 60], [60, 480], [100, 130], [160, 120], [240, 135], [240, 240], [320, 170], [320, 240], [170, 320], [329, 329], [800, 480]] as const;

describe("layout", () => {
  it.each(BOXES)("stays inside a %ix%i box", (w, h) => {
    const box: Box = { x: 7, y: 11, w, h };
    for (const showDial of [true, false]) {
      const l = layoutFor(box, showDial);
      for (const b of [l.time, l.hands, l.small]) {
        if (!b) continue;
        expect(Math.min(b.w, b.h)).toBeGreaterThan(0);
        expect(b.x).toBeGreaterThanOrEqual(box.x);
        expect(b.y).toBeGreaterThanOrEqual(box.y);
        expect(b.x + b.w).toBeLessThanOrEqual(box.x + w);
        expect(b.y + b.h).toBeLessThanOrEqual(box.y + h);
      }
      if (l.dial) expect(l.dial.r).toBeGreaterThan(0);
      if (!showDial) expect(l.dial).toBeUndefined();
    }
  });
  it("keeps only the time in a tiny box", () => {
    const l = layoutFor({ x: 0, y: 0, w: 64, h: 40 }, true);
    expect([l.hands, l.dial, l.small, l.name, l.labels]).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });
});

describe("face", () => {
  const panel = PANELS["240x240"]!;
  const frame = (second: number, showDate = true, mono = false): string => {
    const errors = vi.spyOn(console, "error");
    const screen = { id: "c", name: "c", layout: "full" as const, theme: "dark" as const, cells: [{ ...defaultWidget("clock"), face: "c3551" as const, showDate }] };
    const data = render({ screen, panel: { ...panel, mono }, now: Date.UTC(2026, 11, 23, 15, 38, second) }).toDataURL("image/png");
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    return data;
  };
  it("changes each second, but not on e-ink", () => {
    expect(frame(1)).not.toBe(frame(2));
    expect(frame(1, true, true)).toBe(frame(2, true, true));
  });
  it("leaves the date window blank when the date is off", () => {
    expect(frame(1, false)).not.toBe(frame(1, true));
  });
  it("has a segment letter for every city code", () => {
    expect(cityCodes.filter((code) => !lcdKnows(code))).toEqual([]);
  });
  it("measures segment text in proportion to its height", () => {
    expect(lcdWidth("12-27", 20)).toBeCloseTo(2 * lcdWidth("12-27", 10));
    expect(lcdWidth("88:88", 10)).toBeGreaterThan(lcdWidth("8:88", 10));
  });
});
