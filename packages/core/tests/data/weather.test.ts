import { describe, expect, it, vi } from "vitest";
import { searchPlaces } from "../../src/data/places.ts";
import { weatherIcons } from "../../src/data/types.ts";
import { fetchWeather, weatherIconFor, weatherLabelFor } from "../../src/data/weather.ts";
import { forecast, settings } from "./fixtures.ts";

describe("weather codes", () => {
  it("maps codes to icons and readable labels", () => {
    expect([0, 2, 3, 48, 57, 63, 77, 86, 82, 99].map(weatherIconFor)).toEqual(
      ["clear", "partly", "cloudy", "fog", "drizzle", "rain", "snow", "snow", "showers", "thunder"],
    );
    expect(weatherLabelFor(56)).toBe("Freezing drizzle");
    expect(weatherLabelFor(2)).toBe("Partly cloudy");
    expect([weatherIconFor(42), weatherLabelFor(42)]).toEqual(["unknown", "Unknown"]);
    expect(weatherIcons).toContain(weatherIconFor(95));
  });
});

describe("fetchWeather", () => {
  it("asks for the location in the chosen units", async () => {
    const fetchText = vi.fn(async (_url: string) => forecast());
    await expect(fetchWeather(fetchText, settings(), 5)).resolves.toEqual({
      place: "London", temp: 11.5, high: 13, low: 7, humidity: 82, wind: 9.4,
      code: 3, units: "metric", isDay: true, fetchedAt: 5,
    });
    const url = new URL(fetchText.mock.calls[0]![0]);
    expect(url.pathname).toBe("/v1/forecast");
    expect(url.searchParams.get("temperature_unit")).toBe("celsius");
    expect(url.searchParams.get("wind_speed_unit")).toBe("kmh");
    expect(url.searchParams.get("timezone")).toBe("auto");
    await fetchWeather(fetchText, settings({ units: "imperial" }), 5);
    expect(fetchText.mock.calls[1]![0]).toContain("temperature_unit=fahrenheit&wind_speed_unit=mph");
  });

  it("falls back to the current temperature without daily values", async () => {
    const got = await fetchWeather(async () => forecast({ daily: undefined }), settings(), 0);
    expect([got.high, got.low]).toEqual([11.5, 11.5]);
  });

  it("reports failures without the URL", async () => {
    const offline = async (url: string) => Promise.reject(new Error(`ENOTFOUND ${url}`));
    await expect(fetchWeather(offline, settings(), 0)).rejects.toThrow(/^Could not reach the weather service$/);
    for (const body of ["<html>", "{}", '{"current":{"temperature_2m":"warm"}}']) {
      await expect(fetchWeather(async () => body, settings(), 0)).rejects.toThrow("unexpected answer");
    }
    await expect(fetchWeather(offline, settings({ location: null }), 0)).rejects.toThrow("No location");
  });
});

describe("searchPlaces", () => {
  it("does not ask under two characters", async () => {
    const fetchText = vi.fn(async () => "{}");
    await expect(searchPlaces(fetchText, " a ")).resolves.toEqual([]);
    expect(fetchText).not.toHaveBeenCalled();
  });

  it("maps results and joins the region", async () => {
    const results = [
      { name: "London", latitude: 51.5, longitude: -0.12, admin1: "England", country: "United Kingdom" },
      { name: "Nowhere", latitude: 1, longitude: 2 },
    ];
    const fetchText = vi.fn(async (_url: string) => JSON.stringify({ results }));
    await expect(searchPlaces(fetchText, "Lon don")).resolves.toEqual([
      { name: "London", region: "England, United Kingdom", lat: 51.5, lon: -0.12 },
      { name: "Nowhere", region: "", lat: 1, lon: 2 },
    ]);
    expect(new URL(fetchText.mock.calls[0]![0]).searchParams.get("name")).toBe("Lon don");
    await expect(searchPlaces(async () => "{}", "zzzz")).resolves.toEqual([]);
  });
});
