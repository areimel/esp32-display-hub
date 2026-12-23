import { ArrowLeftRight, Ban, Plus } from "lucide-react";
import { defaultWidget, type Screen, type Widget, type WidgetType } from "@display-hub/core";
import { Button } from "@/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { setCell, swapCells } from "../draft";
import { widgetMeta } from "../widgetMeta";
import { WidgetOptions } from "./options/WidgetOptions";

const choice = "flex flex-col items-center gap-1 rounded-md border py-2 text-xs text-muted-foreground outline-none hover:border-ring/60 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary";

/** Everything about the cells: which is selected, what is in it and how it is set. */
export function CellPanel({ screen, names, selected, problems, onSelect, onChange }: {
  screen: Screen;
  names: string[];
  selected: number;
  problems: Record<string, string>;
  onSelect: (cell: number) => void;
  onChange: (screen: Screen, cell?: number) => void;
}) {
  const widget = screen.cells[selected] ?? null;
  const put = (next: Widget | null) => onChange(setCell(screen, selected, next));
  const prefix = `cells.${selected}.`;
  const own = Object.fromEntries(Object.entries(problems).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]));

  return (
    <section aria-label="Cells" className="space-y-5">
      {screen.cells.length > 1 && (
        <ul className="divide-y border-y">
          {screen.cells.map((cell, i) => {
            const meta = cell ? widgetMeta[cell.type] : null;
            const Icon = meta?.icon ?? Plus;
            const broken = Object.keys(problems).some((k) => k.startsWith(`cells.${i}.`));
            return (
              <li key={i}>
                <button type="button" aria-pressed={i === selected} onClick={() => onSelect(i)}
                  className={cn("flex w-full items-center gap-3 border-l-2 border-transparent px-3 py-2 text-left text-sm outline-none hover:bg-accent/60 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                    i === selected && "border-primary bg-accent")}>
                  <Icon aria-hidden className={cn("size-4", i === selected ? "text-primary" : "text-muted-foreground")} />
                  <span className="flex-1">{names[i]}</span>
                  <span className={broken ? "text-destructive" : "text-muted-foreground"}>{broken ? "Needs attention" : meta?.label ?? "Empty"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="space-y-3">
        <div className="flex min-h-8 items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold">{names[selected]}</h2>
          {screen.cells.length > 1 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="sm"><ArrowLeftRight aria-hidden />Swap with</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {names.map((name, i) => i !== selected && (
                  <DropdownMenuItem key={i} onSelect={() => onChange(swapCells(screen, selected, i), i)}>{name}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        <div role="group" aria-label={`Widget in ${names[selected]}`} className="grid grid-cols-4 gap-1.5">
          {(Object.keys(widgetMeta) as WidgetType[]).map((type) => {
            const { label, icon: Icon } = widgetMeta[type];
            return (
              <button key={type} type="button" aria-pressed={widget?.type === type} className={choice}
                onClick={() => { if (widget?.type !== type) put(defaultWidget(type)); }}>
                <Icon aria-hidden className="size-5" />{label}
              </button>
            );
          })}
          <button type="button" aria-pressed={!widget} className={choice} onClick={() => put(null)}>
            <Ban aria-hidden className="size-5" />Empty
          </button>
        </div>
      </div>

      {widget
        ? <div className="space-y-4 border-t pt-4"><WidgetOptions key={`${selected}-${widget.type}`} widget={widget} onChange={put} problems={own} /></div>
        : <p className="text-sm text-muted-foreground">This cell is empty. Choose a widget to fill it.</p>}
    </section>
  );
}
