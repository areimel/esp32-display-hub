import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Painter, palettes } from "../../src/render/painter.ts";
import { litCountries, MAP_RATIO, worldMap } from "../../src/render/widgets/clock/replicas/shared/worldmap/map.ts";
import { canvas } from "./harness.ts";

/** The standard offset in minutes: the smaller of 1 January and 1 July 2026. */
function standard(timeZone: string): number {
  const format = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" });
  const at = (month: number): number => {
    const name = format.formatToParts(Date.UTC(2026, month, 1, 12)).find((part) => part.type === "timeZoneName")!.value;
    const match = /GMT([+-])(\d\d):(\d\d)/.exec(name);
    return match ? (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : 0;
  };
  return Math.min(at(0), at(6));
}

const CITIES = [
  "Pacific/Pago_Pago", "Pacific/Honolulu", "America/Anchorage", "America/Vancouver", "America/Los_Angeles",
  "America/Edmonton", "America/Denver", "America/Mexico_City", "America/Chicago", "America/New_York",
  "America/Santiago", "America/Halifax", "America/St_Johns", "America/Sao_Paulo", "America/Noronha",
  "Atlantic/Cape_Verde", "UTC", "Europe/Lisbon", "Europe/London", "Europe/Madrid", "Europe/Paris", "Europe/Rome",
  "Europe/Berlin", "Europe/Stockholm", "Europe/Athens", "Africa/Cairo", "Asia/Jerusalem", "Europe/Moscow",
  "Asia/Riyadh", "Asia/Tehran", "Asia/Dubai", "Asia/Kabul", "Asia/Karachi", "Asia/Kolkata", "Asia/Kathmandu",
  "Asia/Dhaka", "Asia/Yangon", "Asia/Bangkok", "Asia/Singapore", "Asia/Hong_Kong", "Asia/Shanghai", "Asia/Taipei",
  "Asia/Seoul", "Asia/Tokyo", "Australia/Adelaide", "Pacific/Guam", "Australia/Sydney", "Pacific/Noumea",
  "Pacific/Auckland",
];

describe("lit countries", () => {
  it.each(CITIES)("has land for %s", (zone) => {
    expect(litCountries(standard(zone))).not.toHaveLength(0);
  });
  it("lights the western edge of Europe and Africa for London", () => {
    const lit = litCountries(0);
    expect(lit).toEqual(expect.arrayContaining(["GB", "IS", "PT", "GH"]));
    expect(lit).not.toContain("FR");
  });
  it("cuts through big countries", () => {
    expect(litCountries(540)).toEqual(expect.arrayContaining(["JP", "RU"]));
    expect(litCountries(180)).toEqual(expect.arrayContaining(["TR", "RU"]));
  });
});

it("keeps the generated file short", () => {
  const file = new URL("../../src/render/widgets/clock/replicas/shared/worldmap/world.generated.ts", import.meta.url);
  expect(readFileSync(file, "utf8").split("\n").length).toBeLessThanOrEqual(300);
});

describe("drawing", () => {
  const offsets = [...new Set(CITIES.map(standard))];
  const box = { x: 10, y: 8, w: 90, h: Math.ceil(90 / MAP_RATIO) };
  const size = { w: box.w + 20, h: box.h + 16 };

  /** Alpha of every pixel after drawing with the given colours on a clear canvas. */
  const draw = (offset: number, land: string, grid?: string, mono = false): Uint8ClampedArray => {
    const { ctx } = canvas(size.w, size.h);
    worldMap(new Painter(ctx, palettes.dark, mono), box, offset, { land, zone: "#f00", grid });
    return ctx.getImageData(0, 0, size.w, size.h).data;
  };

  it.each(offsets)("marks pixels at offset %i, 90 px wide", (offset) => {
    const data = draw(offset, "rgba(0,0,0,0)");
    let marked = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 100) marked++;
    expect(marked).toBeGreaterThanOrEqual(3);
  });
  it.each([false, true])("stays inside its box (mono %s)", (mono) => {
    for (const offset of offsets) {
      const data = draw(offset, "#000", "#000", mono);
      for (let y = 0; y < size.h; y++) {
        for (let x = 0; x < size.w; x++) {
          // One pixel of grace for smoothing and the mono outline.
          if (x >= box.x - 1 && x <= box.x + box.w && y >= box.y - 1 && y <= box.y + box.h) continue;
          expect(data[(y * size.w + x) * 4 + 3]).toBe(0);
        }
      }
    }
  });
});
