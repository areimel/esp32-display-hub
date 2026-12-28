import { useHub } from "@/app/hub";
import { widgetMeta, widgetTypes } from "@/components/widgetMeta";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/ui/dialog";
import { createWidget } from "./session";

/** Asks for the category, which cannot be changed afterwards. */
export function NewWidgetDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { state } = useHub();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">New widget</DialogTitle>
          <DialogDescription>Choose a category. It stays the same for this widget.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-2">
          {widgetTypes.map((type) => {
            const { label, icon: Icon } = widgetMeta[type];
            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  createWidget(type, state.library.widgets.map((w) => w.name));
                }}
                className="flex flex-col items-center gap-2 rounded-md border py-4 text-sm outline-none hover:border-ring/60 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60"
              >
                <Icon aria-hidden className="size-6 text-primary" />
                {label}
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
