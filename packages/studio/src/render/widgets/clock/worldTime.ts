import { WORLD_CITIES, type CityCode, type Settings, type WidgetOf } from "@display-hub/core";
import { standardOffset, zonedTime, type ZonedTime } from "../../time.ts";

/** What a world time face shows now: home time, or the city whose turn it is. */
export interface WorldTime {
  time: ZonedTime;
  /** The city's code; null while the face shows home time. */
  code: CityCode | null;
  /** Minutes ahead of UTC without summer time: the band to light on the map. */
  offset: number;
}

type ClockWidget = WidgetOf<"clock">;
const TURN_MS = 10_000;
const MONO_TURN_MS = 60_000; // e-ink redraws once a minute

/** The city whose turn it is. It follows from the time alone, so the preview and every display agree. */
export function cityNow(widget: ClockWidget, now: number, mono: boolean): CityCode | null {
  if (!widget.worldTime) return null;
  const cities = [widget.city1, widget.city2, widget.city3].filter((slot): slot is CityCode => slot !== "off");
  return cities[Math.floor(now / (mono ? MONO_TURN_MS : TURN_MS)) % cities.length] ?? null;
}

export function worldTime(widget: ClockWidget, now: number, settings: Settings, mono: boolean): WorldTime {
  const code = cityNow(widget, now, mono);
  const timeZone = code ? WORLD_CITIES[code].zone : settings.timeZone;
  return { time: zonedTime(now, { timeZone }), code, offset: standardOffset(now, timeZone) };
}
