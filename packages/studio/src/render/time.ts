import type { Settings } from "@display-hub/core";

export interface ZonedTime { year: number; month: number; day: number; weekday: number; hour: number; minute: number }

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const formats = new Map<string, Intl.DateTimeFormat>();
function formatFor(timeZone: string | null): Intl.DateTimeFormat {
  const key = timeZone ?? "";
  let format = formats.get(key);
  if (format) return format;
  const options: Intl.DateTimeFormatOptions = { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" };
  try {
    format = new Intl.DateTimeFormat("en-US", { ...options, timeZone: timeZone ?? undefined });
  } catch {
    format = new Intl.DateTimeFormat("en-US", options); // an unknown zone still shows a clock
  }
  formats.set(key, format);
  return format;
}

export function zonedTime(now: number, settings: Settings): ZonedTime {
  const parts = formatFor(settings.timeZone).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const year = get("year");
  const month = get("month") - 1;
  const day = get("day");
  return { year, month, day, weekday: new Date(Date.UTC(year, month, day)).getUTCDay(), hour: get("hour") % 24, minute: get("minute") };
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
