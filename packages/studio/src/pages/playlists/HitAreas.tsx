import { pageTheme, type Page, type Panel, type SavedWidget } from "@display-hub/core";
import { Plus } from "lucide-react";
import { cellBoxes } from "@/render";
import { cn } from "@/lib/utils";

/**
 * Clickable areas laid over a preview, one per cell, in the panel's proportions. They sit on the picture,
 * so each takes its colours from its cell's theme, not the app's.
 */
export function HitAreas({ page, panel, widgets, names, selected, onSelect }: {
  page: Page;
  panel: Panel;
  widgets: readonly SavedWidget[];
  names: readonly string[];
  selected: number;
  onSelect: (cell: number) => void;
}) {
  const percent = (value: number, of: number) => `${(value / of) * 100}%`;
  return (
    // The preview's bezel and border are 9px.
    <div className="absolute inset-[9px]">
      {cellBoxes(page.layout, panel).map((box, i) => {
        const cell = page.cells[i];
        const widget = widgets.find((w) => w.id === cell?.widgetId);
        return (
          <button
            key={i}
            type="button"
            aria-pressed={i === selected}
            aria-label={`${names[i]} cell: ${widget?.name ?? "empty"}`}
            onClick={() => onSelect(i)}
            className={cn(
              cell?.theme ?? pageTheme(page),
              "absolute flex items-center justify-center rounded-[3px] outline-2 outline-offset-[-2px] outline-transparent hover:outline-primary/60 focus-visible:outline-foreground",
              i === selected && "outline-primary hover:outline-primary",
              !widget && "border border-dashed border-muted-foreground/50 text-muted-foreground",
            )}
            style={{ left: percent(box.x, panel.w), top: percent(box.y, panel.h), width: percent(box.w, panel.w), height: percent(box.h, panel.h) }}
          >
            {!widget && <Plus aria-hidden className="size-6" />}
          </button>
        );
      })}
    </div>
  );
}
