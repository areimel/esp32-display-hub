import { useState } from "react";
import { widgetScene, type Panel, type SavedWidget, type WidgetType } from "@display-hub/core";
import { Plus } from "lucide-react";
import { useHub } from "@/app/hub";
import { createWidget, type ReturnTo } from "@/pages/widgets/session";
import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/dropdown-menu";
import { Input } from "@/ui/input";
import { cn } from "@/lib/utils";
import { ScenePreview } from "./ScenePreview";
import { widgetMeta, widgetTypes } from "./widgetMeta";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Called once for each widget picked. */
  onPick: (widgetId: string) => void;
  /** Stay open after a pick, so several can be added one after another. */
  multiple?: boolean;
  panel: Panel;
  /** Where a widget made with "New widget" goes once it is saved. */
  returnTo: ReturnTo;
}

/** Picks saved widgets, or starts a new one in the widget editor. */
export function WidgetPickerDialog({ open, onOpenChange, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {/* The content unmounts on close, so search and counts start fresh each time. */}
        <Picker {...rest} close={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Picker({ title, onPick, multiple, panel, returnTo, close }:
  Omit<Props, "open" | "onOpenChange"> & { close: () => void }) {
  const { state } = useHub();
  const { widgets } = state.library;
  const [query, setQuery] = useState("");
  const [type, setType] = useState<WidgetType | null>(null);
  const [added, setAdded] = useState<Record<string, number>>({});

  const needle = query.trim().toLowerCase();
  const found = widgets.filter((w) => (!type || w.widget.type === type) && w.name.toLowerCase().includes(needle));
  const used = widgetTypes.filter((t) => widgets.some((w) => w.widget.type === t));

  const pick = (saved: SavedWidget) => {
    onPick(saved.id);
    if (multiple) setAdded((counts) => ({ ...counts, [saved.id]: (counts[saved.id] ?? 0) + 1 }));
    else close();
  };
  const create = (next: WidgetType) => {
    close();
    createWidget(next, widgets.map((w) => w.name), returnTo);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{multiple ? "Choose as many as you like." : "Choose a widget."}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3">
        <Input type="search" aria-label="Search widgets" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div role="group" aria-label="Category" className="flex flex-wrap gap-1.5">
          {[null, ...used].map((t) => (
            <Button key={t ?? "all"} size="sm" variant={type === t ? "default" : "outline"} aria-pressed={type === t} onClick={() => setType(t)}>
              {t ? widgetMeta[t].plural : "All"}
            </Button>
          ))}
        </div>
      </div>
      {found.length === 0 ? (
        <p role="status" className="py-6 text-center text-sm text-muted-foreground">No widget matches.</p>
      ) : (
        <ul className="grid max-h-[45dvh] grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-3">
          {found.map((saved) => {
            const count = added[saved.id];
            return (
              <li key={saved.id} className={cn("relative flex flex-col justify-end gap-2 rounded-lg border bg-card p-3", count && "border-primary")}>
                <ScenePreview scene={widgetScene(saved.widget, "dark")} label={saved.name} panel={panel} maxHeight={100} />
                <p className="truncate text-center text-sm">{saved.name}</p>
                {count && <p role="status" className="text-center text-xs text-primary">{count === 1 ? "Added" : `Added ${count} times`}</p>}
                <button
                  type="button"
                  aria-label={`${multiple ? "Add" : "Choose"} ${saved.name}`}
                  onClick={() => pick(saved)}
                  className="absolute inset-0 rounded-lg outline-none hover:bg-accent/20 focus-visible:ring-[3px] focus-visible:ring-ring/60"
                />
              </li>
            );
          })}
        </ul>
      )}
      <DialogFooter className="sm:justify-between">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline"><Plus aria-hidden />New widget</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {widgetTypes.map((t) => {
              const { label, icon: Icon } = widgetMeta[t];
              return <DropdownMenuItem key={t} onSelect={() => create(t)}><Icon aria-hidden />{label}</DropdownMenuItem>;
            })}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant={multiple ? "default" : "outline"} onClick={close}>{multiple ? "Done" : "Cancel"}</Button>
      </DialogFooter>
    </>
  );
}
