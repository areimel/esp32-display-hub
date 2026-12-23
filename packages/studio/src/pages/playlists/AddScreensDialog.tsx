import { useState } from "react";
import { Check, Plus } from "lucide-react";
import type { Panel, Screen } from "@display-hub/core";
import { ScreenPreview } from "@/components/ScreenPreview";
import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/ui/dialog";
import { cn } from "@/lib/utils";

/** Pick one or more screens; they are added in the order picked. */
export function AddScreensDialog({ screens, panel, disabled, onAdd }:
  { screens: Screen[]; panel: Panel; disabled?: boolean; onAdd: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); setPicked([]); }}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" disabled={disabled}><Plus aria-hidden />Add screens</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Add screens</DialogTitle>
          <DialogDescription>
            {screens.length ? "Pick as many as you like." : "You have no screens yet. Make one on the Screens page."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 content-start gap-3 overflow-y-auto p-1 sm:grid-cols-3">
          {screens.map((screen) => {
            const order = picked.indexOf(screen.id);
            return (
              <button key={screen.id} type="button" aria-pressed={order >= 0} onClick={() => toggle(screen.id)}
                className={cn("relative flex flex-col items-center gap-2 rounded-md border p-2 text-sm outline-none hover:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-ring/60",
                  order >= 0 && "border-primary bg-primary/10")}>
                <span className="pointer-events-none flex h-24 w-full items-center">
                  <ScreenPreview screen={screen} panel={panel} maxWidth={150} maxHeight={80} />
                </span>
                <span className="w-full truncate">{screen.name}</span>
                {order >= 0 && (
                  <span aria-hidden className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <DialogFooter>
          <Button type="button" disabled={!picked.length} onClick={() => { onAdd(picked); setOpen(false); }}>
            {picked.length > 1 ? `Add ${picked.length} screens` : "Add screen"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
