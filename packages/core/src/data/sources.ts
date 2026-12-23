import type { Settings } from "../model/library.ts";
import type { Screen } from "../model/screen.ts";
import { parseFeed } from "./news.ts";
import type { FetchText, Loaded, NewsFeed, WeatherNow, WidgetData } from "./types.ts";
import { fetchWeather } from "./weather.ts";

const REFRESH_MS = 15 * 60_000;
const RETRY_MS = 60_000;
const TIMEOUT_MS = 15_000;

/** One thing fetched on a schedule. Replaced, never re-pointed, when what it asks for changes. */
class Source<T> {
  state: Loaded<T> = { state: "loading" };
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending: Promise<void> | null = null;
  private abort: AbortController | null = null;
  private stopped = false;
  private readonly load: (signal: AbortSignal) => Promise<T>;
  private readonly unreachable: string;
  private readonly changed: () => void;

  // No parameter properties: Node's type stripping cannot run them.
  constructor(load: (signal: AbortSignal) => Promise<T>, unreachable: string, changed: () => void) {
    this.load = load;
    this.unreachable = unreachable;
    this.changed = changed;
  }

  /** Fetches now, or joins the fetch already under way. */
  refresh(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    this.pending ??= this.run().finally(() => (this.pending = null));
    return this.pending;
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    this.abort?.abort();
  }

  private async run(): Promise<void> {
    clearTimeout(this.timer);
    const abort = (this.abort = new AbortController());
    const timeout = setTimeout(() => abort.abort(), TIMEOUT_MS);
    // Raced as well as passed down, so a fetcher that ignores the signal cannot hang us.
    const expired = new Promise<never>((_, reject) => {
      abort.signal.addEventListener("abort", () => reject(new Error(this.unreachable)));
    });
    let next: Loaded<T>;
    try {
      next = { state: "ok", value: await Promise.race([this.load(abort.signal), expired]) };
    } catch (error) {
      // Loaders only throw messages fit to show.
      const message = error instanceof Error ? error.message : this.unreachable;
      const value = this.state.state === "loading" ? undefined : this.state.value;
      next = { state: "error", message, ...(value !== undefined && { value }) };
    } finally {
      clearTimeout(timeout);
    }
    if (this.stopped) return; // a late answer to a question no longer asked
    this.state = next;
    this.timer = setTimeout(() => void this.refresh(), next.state === "ok" ? REFRESH_MS : RETRY_MS);
    this.changed();
  }
}

export interface DataSourcesOptions {
  fetchText: FetchText;
  now: () => number;
  onChange: (data: WidgetData) => void;
}

/** Keeps the data that the screens' widgets need fresh. */
export class DataSources {
  private weather: { key: string; source: Source<WeatherNow> } | null = null;
  private readonly news = new Map<string, Source<NewsFeed>>();
  private last = JSON.stringify(this.data);
  private readonly options: DataSourcesOptions;

  constructor(options: DataSourcesOptions) {
    this.options = options;
  }

  get data(): WidgetData {
    return {
      weather: this.weather?.source.state ?? null,
      news: Object.fromEntries([...this.news].map(([url, source]) => [url, source.state])),
    };
  }

  configure({ settings, screens }: { settings: Settings; screens: Screen[] }): void {
    const widgets = screens.flatMap((screen) => screen.cells.filter((cell) => cell !== null));
    const wantsWeather = settings.location !== null && widgets.some((w) => w.type === "weather" || w.type === "clock");
    const key = wantsWeather ? JSON.stringify([settings.location, settings.units]) : null;
    if (key !== (this.weather?.key ?? null)) {
      // The old reading is for another place or unit, so it is not carried over.
      this.weather?.source.stop();
      this.weather = key === null ? null : { key, source: this.weatherSource(settings) };
      void this.weather?.source.refresh();
    }

    const feeds = new Set(widgets.flatMap((w) => (w.type === "news" ? [w.feedUrl] : [])));
    for (const [url, source] of this.news) {
      if (feeds.has(url)) continue;
      source.stop();
      this.news.delete(url);
    }
    for (const url of feeds) {
      if (this.news.has(url)) continue;
      const source = this.feedSource(url);
      this.news.set(url, source);
      void source.refresh();
    }
    this.emit();
  }

  async refresh(): Promise<void> {
    await Promise.all([this.weather?.source, ...this.news.values()].map((source) => source?.refresh()));
  }

  stop(): void {
    this.weather?.source.stop();
    for (const source of this.news.values()) source.stop();
    this.weather = null;
    this.news.clear();
    this.last = JSON.stringify(this.data);
  }

  private weatherSource(settings: Settings): Source<WeatherNow> {
    const { fetchText, now } = this.options;
    return new Source(
      (signal) => fetchWeather((url) => fetchText(url, { signal }), settings, now()),
      "Could not reach the weather service",
      () => this.emit(),
    );
  }

  private feedSource(url: string): Source<NewsFeed> {
    const { fetchText, now } = this.options;
    const unreachable = "Could not reach the news feed";
    return new Source(
      async (signal) => {
        const xml = await fetchText(url, { signal }).catch(() => {
          throw new Error(unreachable);
        });
        return { ...parseFeed(xml), fetchedAt: now() };
      },
      unreachable,
      () => this.emit(),
    );
  }

  private emit(): void {
    const data = this.data;
    const next = JSON.stringify(data);
    if (next === this.last) return;
    this.last = next;
    this.options.onChange(data);
  }
}
