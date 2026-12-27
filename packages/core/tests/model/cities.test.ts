import { describe, expect, it } from "vitest";
import { cityCodes, WORLD_CITIES } from "../../src/model/cities.ts";
import { widgetSchema } from "../../src/model/screen.ts";

describe("world cities", () => {
  it("lists 48 cities and UTC, each in a zone the runtime knows", () => {
    expect(cityCodes).toHaveLength(49);
    for (const code of cityCodes) {
      expect(code).toMatch(/^[A-Z]{3}$/);
      expect(() => new Intl.DateTimeFormat("en-US", { timeZone: WORLD_CITIES[code].zone })).not.toThrow();
    }
  });
  it("gives a clock saved before world time its defaults", () => {
    expect(widgetSchema.parse({ type: "clock", face: "c3551", showDate: false })).toEqual({
      type: "clock", face: "c3551", showDate: false, worldTime: false, city1: "LON", city2: "TYO", city3: "SYD",
    });
  });
  it("refuses an unknown city", () => {
    expect(widgetSchema.safeParse({ type: "clock", city1: "XXX" }).success).toBe(false);
  });
});
