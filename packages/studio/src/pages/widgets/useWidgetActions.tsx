import { useState, type ReactNode } from "react";
import { copyWidget, type SavedWidget } from "@display-hub/core";
import { Copy, MonitorSmartphone, Trash2 } from "lucide-react";
import { useAction, useHub } from "@/app/hub";
import type { OverflowItem } from "@/components/OverflowMenu";
import { ShowOnDialog } from "@/components/ShowOnDialog";
import { DeleteWidgetDialog } from "./DeleteWidgetDialog";

/** What can be done to a saved widget from its card or its page, and the dialogs that takes. */
export function useWidgetActions() {
  const { api, state } = useHub();
  const run = useAction();
  const [open, setOpen] = useState<{ kind: "show" | "delete"; widget: SavedWidget } | null>(null);
  const close = () => setOpen(null);

  const showOn = (widget: SavedWidget) => setOpen({ kind: "show", widget });
  const duplicate = (widget: SavedWidget) => {
    const names = state.library.widgets.map((w) => w.name);
    void run(() => api.saveWidget(copyWidget(widget, crypto.randomUUID(), names)), "Widget duplicated");
  };
  const items = (widget: SavedWidget): OverflowItem[] => [
    { label: "Duplicate", icon: Copy, onSelect: () => duplicate(widget) },
    { label: "Delete", icon: Trash2, destructive: true, onSelect: () => setOpen({ kind: "delete", widget }) },
  ];
  const cardItems = (widget: SavedWidget): OverflowItem[] =>
    [{ label: "Show on...", icon: MonitorSmartphone, onSelect: () => showOn(widget) }, ...items(widget)];

  const dialogs: ReactNode = open && (open.kind === "show"
    ? <ShowOnDialog open onOpenChange={close} target={{ kind: "widget", id: open.widget.id }} />
    : <DeleteWidgetDialog widget={open.widget} onClose={close} />);

  return { showOn, items, cardItems, dialogs };
}
