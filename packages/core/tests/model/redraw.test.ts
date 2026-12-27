import { describe, expect, it } from "vitest";
import { defaultWidget, redrawMs, type ClockFace, type Screen } from "../../src/model/screen.ts";

const screen = (...faces: (ClockFace | null)[]): Screen => ({
  id: "s", name: "S", layout: "columns", theme: "dark",
  cells: faces.map((face) => (face ? { ...defaultWidget("clock"), face } : null)),
});

describe("redrawMs", () => {
  it("is a second only for a seconds face on a colour panel", () => {
    expect(redrawMs(screen("c3551"), false)).toBe(1_000);
    expect(redrawMs(screen(null, "c3551"), false)).toBe(1_000);
    expect(redrawMs(screen("c3551"), true)).toBe(60_000);
  });
  it("is a minute otherwise", () => {
    expect(redrawMs(screen("digital", null), false)).toBe(60_000);
    expect(redrawMs(null, false)).toBe(60_000);
    expect(redrawMs(undefined, false)).toBe(60_000);
  });
});
