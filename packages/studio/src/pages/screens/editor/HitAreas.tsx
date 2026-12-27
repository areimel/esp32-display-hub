import { Plus } from "lucide-react";
import type { Panel, Screen } from "@display-hub/core";
import { cellBoxes } from "@/render";
import { cn } from "@/lib/utils";
import { widgetMeta } from "../widgetMeta";

/**
 * Clickable areas laid over a preview, one per cell, in the panel's proportions. They sit on the screen,
 * so they take their colours from the screen's theme, not the app's.
 */
export function HitAreas({ screen, panel, names, selected, onSelect }:
  { screen: Screen; panel: Panel; names: string[]; selected: number; onSelect: (cell: number) => void }) {
  const percent = (value: number, of: number) => `${(value / of) * 100}%`;
  return (
    <div className={cn("absolute inset-[9px]", screen.theme)}>
      {cellBoxes(screen.layout, panel).map((box, i) => {
        const widget = screen.cells[i];
        return (
          <button
            key={i}
            type="button"
            aria-pressed={i === selected}
            aria-label={`${names[i]}: ${widget ? widgetMeta[widget.type].label : "empty"}`}
            onClick={() => onSelect(i)}
            className={cn(
              "absolute flex items-center justify-center rounded-[3px] outline-offset-[-2px] outline-none hover:outline-2 hover:outline-primary/60 focus-visible:outline-2 focus-visible:outline-foreground",
              i === selected && "outline-2 outline-primary hover:outline-primary",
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
