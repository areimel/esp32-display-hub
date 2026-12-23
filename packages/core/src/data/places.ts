import { z } from "zod";
import type { FetchText, Place } from "./types.ts";
import { fetchJson } from "./weather.ts";

const searchSchema = z.object({
  // Absent altogether when nothing matches.
  results: z
    .array(z.object({ name: z.string(), latitude: z.number(), longitude: z.number(), admin1: z.string().optional(), country: z.string().optional() }))
    .optional(),
});

export async function searchPlaces(fetchText: FetchText, query: string): Promise<Place[]> {
  const name = query.trim();
  if (name.length < 2) return [];
  const params = new URLSearchParams({ name, count: "8", language: "en", format: "json" });
  const url = `https://geocoding-api.open-meteo.com/v1/search?${params}`;
  const { results = [] } = await fetchJson(fetchText, url, searchSchema, "place search");
  return results.map((r) => ({
    name: r.name,
    region: [r.admin1, r.country].filter(Boolean).join(", "),
    lat: r.latitude,
    lon: r.longitude,
  }));
}
