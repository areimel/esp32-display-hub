import { visible } from "../safe.ts";
import type { Place, Settings } from "@display-hub/core";
import { UsageError, type Context, type Group } from "../command.ts";

const label = (place: Place): string => [place.name, place.region].filter(Boolean).join(", ");

/**
 * "City" or "City, Region". An exact name wins over a longer one; if places with different labels
 * are still left, the person chooses.
 */
async function findPlace(context: Context, query: string): Promise<Settings["location"]> {
  const [name = "", ...qualifiers] = query.split(",").map((part) => part.trim().toLowerCase());
  const results = await context.client.hub.searchPlaces(name);
  const near = results.filter((p) => qualifiers.every((q) => p.region.toLowerCase().includes(q)));
  const exact = near.filter((p) => p.name.toLowerCase() === name);
  const pool = exact.length ? exact : near;
  const first = pool[0];
  if (!first) throw new Error(`No place found for "${query}".`);
  const choices = [...new Set(pool.map(label))].map(visible);
  if (choices.length > 1) {
    throw new Error(`Several places match "${query}". Pick one as location="Name, Region":\n${choices.map((c) => `  ${c}`).join("\n")}`);
  }
  return { name: first.name, lat: first.lat, lon: first.lon };
}

const oneOf = <T extends string>(key: string, value: string, allowed: readonly T[]): T => {
  if (!(allowed as readonly string[]).includes(value)) throw new UsageError(`${key} is ${allowed.join(" or ")}.`);
  return value as T;
};

async function change(context: Context, settings: Settings, pair: string): Promise<Settings> {
  const split = pair.indexOf("=");
  const key = pair.slice(0, Math.max(0, split));
  const value = pair.slice(split + 1).trim();
  const none = value.toLowerCase() === "none";
  if (key === "location") return { ...settings, location: none ? null : await findPlace(context, value) };
  if (key === "units") return { ...settings, units: oneOf(key, value, ["metric", "imperial"]) };
  if (key === "clock") return { ...settings, hour24: oneOf(key, value, ["12", "24"]) === "24" };
  if (key === "timezone") return { ...settings, timeZone: none ? null : value };
  throw new UsageError(`Set location, units, clock or timezone, as key=value. Got "${pair}".`);
}

const describe = (s: Settings): string => [
  `location: ${s.location ? `${visible(s.location.name)} (${s.location.lat}, ${s.location.lon})` : "none"}`,
  `units: ${s.units}`,
  `clock: ${s.hour24 ? "24" : "12"}`,
  `timezone: ${visible(s.timeZone ?? "the computer's")}`,
].join("\n");

export const settings: Group = {
  title: "Settings",
  commands: [
    {
      name: "settings", summary: "Location, units, clock and time zone",
      async run({ client }) {
        const { library } = await client.hub.getState();
        return { json: library.settings, text: describe(library.settings) };
      },
    },
    {
      name: "settings set", args: "<key=value> [key=value...]", summary: "Change location, units, clock (12|24) or timezone; none clears",
      async run(context) {
        let next = (await context.client.hub.getState()).library.settings;
        for (const pair of context.args) next = await change(context, next, pair);
        await context.client.hub.saveSettings(next);
        return { json: next, text: describe(next) };
      },
    },
  ],
};
