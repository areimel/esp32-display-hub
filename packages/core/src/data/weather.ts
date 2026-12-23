import { z } from "zod";
import type { Settings } from "../model/library.ts";
import type { FetchText, WeatherIcon, WeatherNow } from "./types.ts";

// WMO weather codes as Open-Meteo reports them; ported from the desk clock's WeatherCodes.h.
const CODES: [codes: number[], icon: WeatherIcon, label: string][] = [
  [[0], "clear", "Clear"],
  [[1], "clear", "Mostly clear"],
  [[2], "partly", "Partly cloudy"],
  [[3], "cloudy", "Overcast"],
  [[45, 48], "fog", "Fog"],
  [[51, 53, 55], "drizzle", "Drizzle"],
  [[56, 57], "drizzle", "Freezing drizzle"],
  [[61], "rain", "Light rain"],
  [[63], "rain", "Rain"],
  [[65], "rain", "Heavy rain"],
  [[66, 67], "rain", "Freezing rain"],
  [[71, 73], "snow", "Snow"],
  [[75], "snow", "Heavy snow"],
  [[77], "snow", "Snow grains"],
  [[80, 81], "showers", "Showers"],
  [[82], "showers", "Heavy showers"],
  [[85, 86], "snow", "Snow showers"],
  [[95], "thunder", "Thunderstorm"],
  [[96, 99], "thunder", "Thunderstorm with hail"],
];

const entryFor = (code: number) => CODES.find(([codes]) => codes.includes(code));

export const weatherIconFor = (code: number): WeatherIcon => entryFor(code)?.[1] ?? "unknown";
export const weatherLabelFor = (code: number): string => entryFor(code)?.[2] ?? "Unknown";

/**
 * GET and validate JSON. Errors name only the service: the underlying ones can quote the URL,
 * which holds the location.
 */
export async function fetchJson<T>(fetchText: FetchText, url: string, schema: z.ZodType<T>, service: string): Promise<T> {
  let body: string;
  try {
    body = await fetchText(url);
  } catch {
    throw new Error(`Could not reach the ${service} service`);
  }
  try {
    return schema.parse(JSON.parse(body));
  } catch {
    throw new Error(`The ${service} service sent an unexpected answer`);
  }
}

const dayValues = z.array(z.number().nullable()).optional();
const forecastSchema = z.object({
  current: z.object({
    temperature_2m: z.number(),
    relative_humidity_2m: z.number(),
    weather_code: z.number().int(),
    wind_speed_10m: z.number(),
    is_day: z.number(),
  }),
  daily: z.object({ temperature_2m_max: dayValues, temperature_2m_min: dayValues }).optional(),
});

export async function fetchWeather(fetchText: FetchText, settings: Settings, now: number): Promise<WeatherNow> {
  const { location, units } = settings;
  if (!location) throw new Error("No location is set");
  const imperial = units === "imperial";
  const query = new URLSearchParams({
    latitude: String(location.lat),
    longitude: String(location.lon),
    current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
    daily: "temperature_2m_max,temperature_2m_min",
    temperature_unit: imperial ? "fahrenheit" : "celsius",
    wind_speed_unit: imperial ? "mph" : "kmh",
    timezone: "auto",
    forecast_days: "1",
  });
  const url = `https://api.open-meteo.com/v1/forecast?${query}`;
  const { current, daily } = await fetchJson(fetchText, url, forecastSchema, "weather");
  return {
    place: location.name,
    temp: current.temperature_2m,
    // A missing daily block still leaves a usable reading.
    high: daily?.temperature_2m_max?.[0] ?? current.temperature_2m,
    low: daily?.temperature_2m_min?.[0] ?? current.temperature_2m,
    humidity: Math.round(current.relative_humidity_2m),
    wind: current.wind_speed_10m,
    code: current.weather_code,
    units,
    isDay: current.is_day === 1,
    fetchedAt: now,
  };
}
