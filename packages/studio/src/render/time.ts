import type { Settings } from "@display-hub/core";

export interface ZonedTime { year: number; month: number; day: number; weekday: number; hour: number; minute: number; second: number; dst: boolean }

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const formats = new Map<string, Intl.DateTimeFormat>();
function formatFor(timeZone: string | null): Intl.DateTimeFormat {
  const key = timeZone ?? "";
  let format = formats.get(key);
  if (format) return format;
  const options: Intl.DateTimeFormatOptions = { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" };
  try {
    format = new Intl.DateTimeFormat("en-US", { ...options, timeZone: timeZone ?? undefined });
  } catch {
    format = new Intl.DateTimeFormat("en-US", options); // an unknown zone still shows a clock
  }
  formats.set(key, format);
  return format;
}

type WallTime = Omit<ZonedTime, "weekday" | "dst">;
function wallTime(now: number, timeZone: string | null): WallTime {
  const parts = formatFor(timeZone).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get("year"), month: get("month") - 1, day: get("day"), hour: get("hour") % 24, minute: get("minute"), second: get("second") };
}

/** How far the zone is ahead of UTC at `at`, in whole minutes. */
function offsetAt(at: number, timeZone: string | null): number {
  const t = wallTime(at, timeZone);
  return Math.round((Date.UTC(t.year, t.month, t.day, t.hour, t.minute, t.second) - at) / 60_000);
}

/** The zone's offset without summer time, in minutes, under the rules that apply from `now` on. */
export function standardOffset(now: number, timeZone: string | null): number {
  const year = new Date(now).getUTCFullYear();
  /** The next first of `month`: a zone that has stopped changing its clocks must not be judged by its past. */
  const next = (month: number): number => {
    const at = Date.UTC(year, month, 1);
    return offsetAt(at < now ? Date.UTC(year + 1, month, 1) : at, timeZone);
  };
  // Clocks are put forward in one half of the year only, so standard time is the smaller offset.
  return Math.min(next(0), next(6));
}

export function zonedTime(now: number, { timeZone }: Pick<Settings, "timeZone">): ZonedTime {
  const wall = wallTime(now, timeZone);
  const weekday = new Date(Date.UTC(wall.year, wall.month, wall.day)).getUTCDay();
  return { ...wall, weekday, dst: offsetAt(now, timeZone) > standardOffset(now, timeZone) };
}

/** 24 h: 0..23. 12 h: 1..12. */
export const displayHour = (hour: number, hour24: boolean): number => (hour24 ? hour : hour % 12 || 12);

export const pad2 = (n: number): string => String(n).padStart(2, "0");

export interface ClockText { hours: string; minutes: string; suffix: "" | "AM" | "PM" }
export function clockText(t: ZonedTime, hour24: boolean): ClockText {
  const hour = displayHour(t.hour, hour24);
  return { hours: hour24 ? pad2(hour) : String(hour), minutes: pad2(t.minute), suffix: hour24 ? "" : t.hour >= 12 ? "PM" : "AM" };
}

/** The date from longest to shortest, so a box can take the first that fits. */
export function dateTexts(t: ZonedTime): string[] {
  const day = WEEKDAYS[t.weekday] ?? "";
  const month = MONTHS[t.month] ?? "";
  const d3 = day.slice(0, 3);
  const m3 = month.slice(0, 3);
  return [`${day}, ${month} ${t.day}`, `${d3}, ${m3} ${t.day}`, `${m3} ${t.day}`].map((s) => s.toUpperCase());
}
