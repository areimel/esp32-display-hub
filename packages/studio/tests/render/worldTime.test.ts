import { defaultWidget, settingsSchema } from "@display-hub/core";
import { describe, expect, it } from "vitest";
import { standardOffset } from "../../src/render/time.ts";
import { cityNow, worldTime } from "../../src/render/widgets/clock/worldTime.ts";

const START = Date.UTC(2026, 11, 23, 15, 38);
const on = { ...defaultWidget("clock"), worldTime: true };
const settings = settingsSchema.parse({ timeZone: "America/New_York" });
/** The city shown at each second for `length` seconds. */
const turns = (widget: typeof on, length: number, mono = false) =>
  Array.from({ length }, (_, s) => cityNow(widget, START + s * 1000, mono));

describe("the city cycle", () => {
  it("gives each city ten seconds and leaves home out", () => {
    const shown = turns(on, 60);
    for (const code of ["LON", "TYO", "SYD"]) expect(shown.filter((c) => c === code)).toHaveLength(20);
    expect(shown).not.toContain(null);
    expect(shown.filter((c, i) => i > 0 && c !== shown[i - 1])).toHaveLength(5);
  });
  it("skips slots that are off", () => {
    expect(new Set(turns({ ...on, city2: "off" }, 60))).toEqual(new Set(["LON", "SYD"]));
    expect(new Set(turns({ ...on, city1: "off", city2: "off" }, 60))).toEqual(new Set(["SYD"]));
  });
  it("shows home when it is switched off or has no city", () => {
    expect(new Set(turns({ ...on, worldTime: false }, 30))).toEqual(new Set([null]));
    expect(new Set(turns({ ...on, city1: "off", city2: "off", city3: "off" }, 30))).toEqual(new Set([null]));
  });
  it("changes once a minute on e-ink", () => {
    expect(new Set(turns(on, 60, true)).size).toBe(1);
    expect(new Set(turns(on, 180, true)).size).toBe(3);
  });
});

describe("worldTime", () => {
  it("judges a zone by the rules ahead, not by its past", () => {
    // Istanbul left its clocks on summer time for good in September 2016.
    expect(standardOffset(Date.UTC(2016, 3, 1), "Europe/Istanbul")).toBe(180);
    expect(standardOffset(Date.UTC(2015, 11, 1), "Europe/Istanbul")).toBe(120);
  });
  it("gives the city's own time and date", () => {
    const tokyo = { ...on, city1: "TYO" as const, city2: "off" as const, city3: "off" as const };
    expect(worldTime(tokyo, START, settings, false)).toMatchObject({ code: "TYO", offset: 540, time: { day: 24, hour: 0, minute: 38 } });
    expect(worldTime({ ...on, worldTime: false }, START, settings, false)).toMatchObject({ code: null, offset: -300, time: { hour: 10 } });
  });
  it("keeps the standard offset in summer, in both hemispheres", () => {
    for (const month of [0, 6]) {
      expect(standardOffset(Date.UTC(2026, month, 10), "Europe/London")).toBe(0);
      expect(standardOffset(Date.UTC(2026, month, 10), "Australia/Sydney")).toBe(600);
      expect(standardOffset(Date.UTC(2026, month, 10), "Asia/Kathmandu")).toBe(345);
    }
  });
});
