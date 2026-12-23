import { settingsSchema, type Settings } from "../../src/model/library.ts";

export const settings = (over: Partial<Settings> = {}): Settings => ({
  ...settingsSchema.parse({ location: { name: "London", lat: 51.5, lon: -0.12 }, units: "metric" }),
  ...over,
});

export const forecast = (over: object = {}): string =>
  JSON.stringify({
    current: { temperature_2m: 11.5, relative_humidity_2m: 81.6, weather_code: 3, wind_speed_10m: 9.4, is_day: 1 },
    daily: { temperature_2m_max: [13], temperature_2m_min: [7] },
    ...over,
  });

export const rss = (...titles: string[]): string =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>Feed</title>${titles
    .map((t) => `<item><title>${t}</title></item>`)
    .join("")}</channel></rss>`;
