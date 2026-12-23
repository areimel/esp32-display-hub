import type { WidgetData } from "../data/types.ts";
import type { Settings } from "../model/library.ts";
import type { Screen } from "../model/screen.ts";

/**
 * Everything a picture of `screen` is made from, apart from the time. Edits and fetches replace
 * objects, so comparing references tells whether a redraw is due.
 */
export function frameInputs(screen: Screen, settings: Settings, data: WidgetData): unknown[] {
  const used = screen.cells.flatMap<unknown>((widget) => {
    if (widget?.type === "weather" || widget?.type === "clock") return [data.weather];
    return widget?.type === "news" ? [data.news[widget.feedUrl]] : [];
  });
  return [screen, settings, ...used];
}

export const sameInputs = (a: unknown[], b: unknown[]): boolean => a.length === b.length && a.every((value, i) => value === b[i]);
