import { useState } from "react";
import { useHub } from "@/app/hub";
import { describePanel, previewPanels, type PreviewPanel } from "@/components/panels";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";
import { cn } from "@/lib/utils";

/** The last display chosen, so the directory and the widget page preview on the same one. */
let chosen = "";

export function usePreviewPanel() {
  const { state } = useHub();
  const panels = previewPanels(state);
  const [id, setId] = useState(chosen);
  const current = panels.find((p) => p.id === id) ?? panels[0]!;
  const select = (next: string) => {
    chosen = next;
    setId(next);
  };
  return { panels, current, select };
}

export function PanelSelect({ panels, current, select, className }:
  { panels: PreviewPanel[]; current: PreviewPanel; select: (id: string) => void; className?: string }) {
  return (
    <Select value={current.id} onValueChange={select}>
      <SelectTrigger aria-label="Preview on" size="sm" className={cn("max-w-full", className)}><SelectValue /></SelectTrigger>
      <SelectContent>
        {panels.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}, {describePanel(p.panel)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
