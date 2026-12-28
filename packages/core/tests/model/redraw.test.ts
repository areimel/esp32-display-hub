import { describe, expect, it } from "vitest";
import { redrawMs, type Scene } from "../../src/model/scene.ts";
import { defaultWidget, type ClockFace } from "../../src/model/widget.ts";

const scene = (...faces: (ClockFace | null)[]): Scene => ({
  layout: "columns",
  cells: faces.map((face) => (face ? { widget: { ...defaultWidget("clock"), face }, theme: "dark" } : null)),
});

describe("redrawMs", () => {
  it("is a second only for a seconds face on a colour panel", () => {
    expect(redrawMs(scene("c3551"), false)).toBe(1_000);
    expect(redrawMs(scene(null, "c3551"), false)).toBe(1_000);
    expect(redrawMs(scene("c3551"), true)).toBe(60_000);
  });
  it("is a minute otherwise", () => {
    expect(redrawMs(scene("digital", null), false)).toBe(60_000);
    expect(redrawMs(null, false)).toBe(60_000);
    expect(redrawMs(undefined, false)).toBe(60_000);
  });
});
