import { widgetUses, type Library, type SavedWidget, type WidgetType } from "@display-hub/core";
import { widgetTypes } from "@/components/widgetMeta";
import { isUsed } from "./uses";

export type UsedFilter = "all" | "used" | "unused";
export interface WidgetFilter { query: string; type: WidgetType | null; used: UsedFilter }

export const noFilter: WidgetFilter = { query: "", type: null, used: "all" };

export function filterWidgets(library: Library, { query, type, used }: WidgetFilter): SavedWidget[] {
  const needle = query.trim().toLowerCase();
  return library.widgets.filter((saved) =>
    (!type || saved.widget.type === type)
    && saved.name.toLowerCase().includes(needle)
    && (used === "all" || isUsed(widgetUses(library, saved.id)) === (used === "used")));
}

/** By category, in the order categories are listed; categories with nothing are left out. */
export function groupByType(widgets: readonly SavedWidget[]): { type: WidgetType; widgets: SavedWidget[] }[] {
  return widgetTypes.flatMap((type) => {
    const own = widgets.filter((saved) => saved.widget.type === type);
    return own.length ? [{ type, widgets: own }] : [];
  });
}
