import { useState } from "react";
import { fillCell, setPageCell, type Page, type Panel } from "@display-hub/core";
import { useHub } from "@/app/hub";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WidgetPickerDialog } from "@/components/WidgetPickerDialog";
import { widgetMeta } from "@/components/widgetMeta";
import { openWidget } from "@/pages/widgets/session";
import { Button } from "@/ui/button";

/** The selected cell of a page: its widget and its colours. */
export function CellPanel({ playlistId, page, index, name, panel, onChange }: {
  playlistId: string;
  page: Page;
  index: number;
  name: string;
  panel: Panel;
  onChange: (change: (current: Page) => Page) => void;
}) {
  const { state } = useHub();
  const [picking, setPicking] = useState(false);
  const cell = page.cells[index] ?? null;
  const saved = state.library.widgets.find((w) => w.id === cell?.widgetId);

  return (
    <section aria-label={`${name} cell`} className="min-w-0 space-y-3">
      <h3 className="text-xs font-medium text-muted-foreground">{name} cell</h3>
      <div className="space-y-2 rounded-lg border bg-card p-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{saved?.name ?? "Empty"}</p>
          {saved && <p className="text-sm text-muted-foreground">{widgetMeta[saved.widget.type].label}</p>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={() => setPicking(true)}>{saved ? "Change..." : "Choose a widget"}</Button>
          {saved && <Button type="button" variant="ghost" size="sm" onClick={() => openWidget(saved, "edit")}>Edit widget</Button>}
        </div>
      </div>
      {cell && (
        <>
          <ThemeToggle value={cell.theme} label={`Colours of the ${name.toLowerCase()} cell`}
            onChange={(theme) => onChange((p) => {
              const now = p.cells[index];
              return now ? setPageCell(p, index, { ...now, theme }) : p;
            })} />
          <div>
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange((p) => setPageCell(p, index, null))}>Clear cell</Button>
          </div>
        </>
      )}
      <WidgetPickerDialog open={picking} onOpenChange={setPicking} panel={panel}
        returnTo={{ kind: "cell", playlistId, pageId: page.id, cell: index }}
        title={`Choose a widget for the ${name.toLowerCase()} cell`}
        onPick={(widgetId) => onChange((p) => fillCell(p, index, widgetId))} />
    </section>
  );
}
