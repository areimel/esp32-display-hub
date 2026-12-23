/** Data the widgets draw, already fetched and tidied. Drawing never fetches. */
export const weatherIcons = ["clear", "partly", "cloudy", "fog", "drizzle", "rain", "snow", "showers", "thunder", "unknown"] as const;
export type WeatherIcon = (typeof weatherIcons)[number];

export interface WeatherNow {
  place: string;
  temp: number;
  high: number;
  low: number;
  humidity: number;
  wind: number;
  /** WMO code; see weatherIconFor and weatherLabelFor. */
  code: number;
  units: "metric" | "imperial";
  isDay: boolean;
  fetchedAt: number;
}

export interface NewsFeed {
  title: string;
  items: { title: string; publishedAt: number | null }[];
  fetchedAt: number;
}

/** `loading` before a first answer; `error` keeps the last good value when there is one. */
export type Loaded<T> = { state: "loading" } | { state: "ok"; value: T } | { state: "error"; message: string; value?: T };

export interface WidgetData {
  /** null when no location is set. */
  weather: Loaded<WeatherNow> | null;
  /** Keyed by feed URL. */
  news: Record<string, Loaded<NewsFeed>>;
}

export interface Place { name: string; region: string; lat: number; lon: number }
export type FetchText = (url: string, init?: { signal?: AbortSignal }) => Promise<string>;
