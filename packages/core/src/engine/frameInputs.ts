import type { WidgetData } from "../data/types.ts";
import type { Settings } from "../model/library.ts";
import { sceneParts, type Scene } from "../model/scene.ts";

/**
 * Everything a picture of `scene` is made from, apart from the time. Edits and fetches replace
 * objects, so comparing references tells whether a redraw is due.
 */
export function frameInputs(scene: Scene, settings: Settings, data: WidgetData): unknown[] {
  const used = scene.cells.flatMap<unknown>((cell) => {
    if (cell?.widget.type === "weather" || cell?.widget.type === "clock") return [data.weather];
    return cell?.widget.type === "news" ? [data.news[cell.widget.feedUrl]] : [];
  });
  return [...sceneParts(scene), settings, ...used];
}

export const sameInputs = (a: unknown[], b: unknown[]): boolean => a.length === b.length && a.every((value, i) => value === b[i]);
