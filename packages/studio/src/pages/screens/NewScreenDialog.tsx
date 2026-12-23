import type { LayoutId, Panel } from "@display-hub/core";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/ui/dialog";
import { LayoutPicker } from "./LayoutDiagram";

export function NewScreenDialog({ open, panel, onOpenChange, onPick }:
  { open: boolean; panel: Panel; onOpenChange: (open: boolean) => void; onPick: (layout: LayoutId) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">New screen</DialogTitle>
          <DialogDescription>Choose how to divide it. You can change this later.</DialogDescription>
        </DialogHeader>
        <LayoutPicker labelled panel={panel} onPick={onPick} />
      </DialogContent>
    </Dialog>
  );
}
