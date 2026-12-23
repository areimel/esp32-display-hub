import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataSources } from "../../src/data/sources.ts";
import type { FetchText, WidgetData } from "../../src/data/types.ts";
import { defaultWidget, screenSchema, type Widget } from "../../src/model/screen.ts";
import { forecast, rss, settings } from "./fixtures.ts";

const MIN = 60_000;
const A = "https://a.example/rss";
const B = "https://b.example/rss";
const screen = (widget: Widget | null) => screenSchema.parse({ id: "s", name: "S", layout: "full", cells: [widget] });
const news = (feedUrl: string) => screen({ ...defaultWidget("news"), feedUrl });
const weather = screen(defaultWidget("weather"));
const answer: FetchText = async (url) => (url.includes("open-meteo") ? forecast() : rss("Hi"));
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

function make(impl: FetchText = answer) {
  const fetchText = vi.fn(impl);
  const onChange = vi.fn<(data: WidgetData) => void>();
  return { fetchText, onChange, sources: new DataSources({ fetchText, now: () => Date.now(), onChange }) };
}

beforeEach(() => vi.useFakeTimers({ now: 0 }));
afterEach(() => vi.useRealTimers());

describe("DataSources", () => {
  it("fetches only what the screens need", async () => {
    const { sources, fetchText, onChange } = make();
    sources.configure({ settings: settings(), screens: [screen(defaultWidget("text")), screen(null)] });
    sources.configure({ settings: settings({ location: null }), screens: [weather] });
    expect(fetchText).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(sources.data).toEqual({ weather: null, news: {} });

    sources.configure({ settings: settings(), screens: [screen(defaultWidget("clock")), news(A), news(A)] });
    expect(sources.data).toEqual({ weather: { state: "loading" }, news: { [A]: { state: "loading" } } });
    await tick();
    expect(fetchText).toHaveBeenCalledTimes(2);
    expect(sources.data.weather).toMatchObject({ state: "ok", value: { temp: 11.5 } });
    expect(sources.data.news[A]).toMatchObject({ state: "ok", value: { title: "Feed", fetchedAt: 0 } });
    expect(onChange).toHaveBeenLastCalledWith(sources.data);
    sources.stop();
  });

  it("refreshes every 15 minutes and retries errors after 1", async () => {
    let down = false;
    const { sources, fetchText, onChange } = make(async (url) => {
      if (down) throw new Error(`getaddrinfo ${url}`);
      return answer(url);
    });
    sources.configure({ settings: settings(), screens: [weather] });
    await tick(15 * MIN - 1);
    expect(fetchText).toHaveBeenCalledTimes(1);
    down = true;
    await tick(1);
    expect(sources.data.weather).toMatchObject({ state: "error", message: "Could not reach the weather service", value: { temp: 11.5 } });
    const changes = onChange.mock.calls.length;
    await tick(MIN);
    expect(fetchText).toHaveBeenCalledTimes(3);
    expect(onChange).toHaveBeenCalledTimes(changes); // the same error again is no news
    down = false;
    await tick(MIN);
    expect(sources.data.weather?.state).toBe("ok");
    sources.stop();
    await tick(60 * MIN);
    expect(fetchText).toHaveBeenCalledTimes(4);
  });

  it("times out a fetch and aborts its signal", async () => {
    let signal: AbortSignal | undefined;
    const { sources } = make((_url, init) => {
      signal = init?.signal;
      return new Promise(() => {});
    });
    sources.configure({ settings: settings(), screens: [news(A)] });
    await tick(15_000);
    expect(signal?.aborted).toBe(true);
    expect(sources.data.news[A]).toEqual({ state: "error", message: "Could not reach the news feed" });
    sources.stop();
  });

  it("explains a page that is not a feed", async () => {
    const { sources } = make(async () => "<html/>");
    sources.configure({ settings: settings(), screens: [news(A)] });
    await tick();
    expect(sources.data.news[A]).toEqual({ state: "error", message: "That address is not an RSS or Atom feed" });
    sources.stop();
  });

  it("joins requests already in flight", async () => {
    const { sources, fetchText } = make();
    sources.configure({ settings: settings(), screens: [weather, news(A)] });
    sources.configure({ settings: settings(), screens: [weather, news(A)] });
    await sources.refresh();
    expect(fetchText).toHaveBeenCalledTimes(2);
    await sources.refresh();
    expect(fetchText).toHaveBeenCalledTimes(4);
    sources.stop();
  });

  it("refetches on a new location or units and ignores the old answer", async () => {
    const waiting: ((body: string) => void)[] = [];
    const { sources, fetchText } = make(() => new Promise((resolve) => waiting.push(resolve)));
    const degrees = (temperature_2m: number) =>
      forecast({ current: { temperature_2m, relative_humidity_2m: 1, weather_code: 0, wind_speed_10m: 0, is_day: 0 } });
    sources.configure({ settings: settings(), screens: [weather] });
    sources.configure({ settings: settings({ units: "imperial" }), screens: [weather] });
    expect(fetchText).toHaveBeenCalledTimes(2);
    waiting[1]!(degrees(50));
    waiting[0]!(degrees(10));
    await tick();
    expect(sources.data.weather).toMatchObject({ value: { temp: 50, units: "imperial" } });
    sources.configure({ settings: settings({ location: { name: "Paris", lat: 48.9, lon: 2.4 } }), screens: [weather] });
    expect(sources.data.weather).toEqual({ state: "loading" });
    expect(fetchText).toHaveBeenCalledTimes(3);
    sources.stop();
  });

  it("drops feeds no longer used", async () => {
    const { sources, fetchText, onChange } = make();
    sources.configure({ settings: settings(), screens: [news(A), news(B)] });
    await tick();
    sources.configure({ settings: settings(), screens: [news(B)] });
    expect(Object.keys(sources.data.news)).toEqual([B]);
    expect(onChange).toHaveBeenLastCalledWith(sources.data);
    fetchText.mockClear();
    await tick(15 * MIN);
    expect(fetchText.mock.calls.map(([url]) => url)).toEqual([B]);
    sources.stop();
  });
});
