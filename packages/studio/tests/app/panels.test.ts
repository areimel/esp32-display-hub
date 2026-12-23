import { describe, expect, it } from "vitest";
import { toBlackAndWhite } from "@/components/mono";
import { describePanel, panelKey, previewPanels, samplePanels } from "@/components/panels";
import { createMockApi } from "@/dev/mockApi";

describe("previewPanels", () => {
  it("lists paired displays first and one entry per geometry", async () => {
    const state = await createMockApi().getState();
    const panels = previewPanels(state);
    expect(panels.slice(0, 3).map((p) => p.label)).toEqual(["Desk", "Hallway", "Kitchen e-ink"]);
    const keys = panels.map((p) => panelKey(p.panel));
    expect(new Set(keys).size).toBe(keys.length);
    // CYD, StopWatch and X4 are covered by the paired displays.
    expect(panels.map((p) => p.label)).not.toContain("CYD");
    expect(panels).toHaveLength(samplePanels.length);
  });

  it("is the samples when nothing is paired", async () => {
    const state = await createMockApi().getState();
    expect(previewPanels({ ...state, library: { ...state.library, devices: [] } })).toEqual(samplePanels);
  });

  it("describes shape and colour", () => {
    expect(describePanel({ w: 466, h: 466, round: true, mono: false })).toBe("466×466, round");
    expect(describePanel({ w: 800, h: 480, round: false, mono: true })).toBe("800×480, black and white");
  });
});

describe("toBlackAndWhite", () => {
  it("keeps only pure black and white, opaque", () => {
    const pixels = new Uint8ClampedArray([200, 200, 200, 10, 40, 40, 40, 255]);
    toBlackAndWhite(pixels);
    expect([...pixels]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
  });
});
