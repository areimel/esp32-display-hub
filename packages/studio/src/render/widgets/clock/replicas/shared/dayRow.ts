// The words above the time on a world time watch.
import { pad2, WEEKDAYS } from "../../../../time.ts";
import type { WorldTime } from "../../worldTime.ts";

/** The weekday, or the city's code in its place, and the month-day. Without the date only a code is left. */
export function dayAndDate({ time, code }: WorldTime, showDate: boolean): { day: string; date: string } {
  const weekday = (WEEKDAYS[time.weekday] ?? "").slice(0, 3).toUpperCase();
  return { day: code ?? (showDate ? weekday : ""), date: showDate ? `${time.month + 1}-${pad2(time.day)}` : "" };
}
