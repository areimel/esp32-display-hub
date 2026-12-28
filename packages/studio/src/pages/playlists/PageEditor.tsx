import { useState } from "react";
import { isPlayable, pageLabel, pageScene, setPageLayout, type LayoutId, type Page, type Panel } from "@display-hub/core";
import { useHub } from "@/app/hub";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LayoutPicker } from "@/components/LayoutPicker";
import { ScenePreview } from "@/components/ScenePreview";
import { cellBoxes } from "@/render";
import { CellPanel } from "./CellPanel";
import { cellNames } from "./cells";
import { layoutWarning } from "./editing";
import { HitAreas } from "./HitAreas";
import { select, selection } from "./selection";

const PREVIEW_HEIGHT = 360;

/** One page: its layout, a large preview with clickable cells, and the selected cell. */
export function PageEditor({ playlistId, page, panel, panelLabel, onChange }: {
  playlistId: string;
  page: Page;
  panel: Panel;
  panelLabel: string;
  onChange: (change: (current: Page) => Page) => void;
}) {
  const { state } = useHub();
  const { library } = state;
  const [cell, setCell] = useState(() => (selection().pageId === page.id ? selection().cell : 0));
  const selectCell = (index: number) => {
    select({ pageId: page.id, cell: index });
    setCell(index);
  };
  const [pending, setPending] = useState<{ layout: LayoutId; warning: string } | null>(null);
  const names = cellNames(page.layout, cellBoxes(page.layout, panel));
  const selected = cell < names.length ? cell : 0;
  // As tall as PREVIEW_HEIGHT allows, up to twice the panel; 18px is the bezel and border.
  const width = Math.min(panel.w * 2, (PREVIEW_HEIGHT * panel.w) / panel.h) + 18;

  const apply = (layout: LayoutId) => onChange((p) => setPageLayout(p, layout));
  const changeLayout = (layout: LayoutId) => {
    const warning = layoutWarning(library, page, layout);
    if (warning) setPending({ layout, warning });
    else apply(layout);
  };

  return (
    <div className="@container min-w-0">
      <div className="grid gap-5 @xl:grid-cols-[minmax(0,1fr)_13rem]">
        <div className="min-w-0 space-y-3">
          <LayoutPicker value={page.layout} onChange={changeLayout} panel={panel} label="Page layout" />
          <div className="flex items-center justify-center rounded-lg bg-stage p-4">
            <div className="relative w-full" style={{ maxWidth: width }}>
              <ScenePreview scene={pageScene(library, page)} label={pageLabel(library, page)} panel={panel} />
              <HitAreas page={page} panel={panel} widgets={library.widgets} names={names} selected={selected} onSelect={selectCell} />
            </div>
          </div>
          <p className="text-center text-sm text-muted-foreground">Preview on {panelLabel} · click a cell to change it</p>
          {!isPlayable(page) && <p role="status" className="text-center text-sm text-muted-foreground">Empty pages are skipped</p>}
        </div>
        <CellPanel key={selected} playlistId={playlistId} page={page} index={selected} name={names[selected]!} panel={panel} onChange={onChange} />
      </div>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title="Change the layout?"
        description={pending?.warning}
        confirmLabel="Change layout"
        onConfirm={() => { if (pending) apply(pending.layout); }}
      />
    </div>
  );
}
