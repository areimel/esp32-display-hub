import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { screenSchema, type LayoutId, type Screen } from "@display-hub/core";
import { useAction, useHub } from "@/app/hub";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { previewPanels } from "@/components/panels";
import { cellBoxes } from "@/render";
import { Button } from "@/ui/button";
import { cellNames } from "../cells";
import { relayout, sameValue, screenProblems } from "../draft";
import { setSession, type EditSession } from "../session";
import { CellPanel } from "./CellPanel";
import { Stage } from "./Stage";

export function Editor({ session }: { session: EditSession }) {
  const { api, state } = useHub();
  const act = useAction();
  const panels = previewPanels(state);
  const [panelId, setPanelId] = useState(panels[0]!.id);
  const [leaving, setLeaving] = useState(false);
  const current = panels.find((p) => p.id === panelId) ?? panels[0]!;
  const { draft, isNew, dirty } = session;
  const saved = state.library.screens.find((s) => s.id === draft.id);
  const problems = screenProblems(draft);
  const selected = Math.min(session.cell, draft.cells.length - 1);
  const names = cellNames(draft.layout, cellBoxes(draft.layout, current.panel));
  const invalid = Object.keys(problems).length > 0;

  const change = (next: Screen, cell = selected, spare = session.spare) =>
    setSession({ draft: next, isNew, spare, cell: Math.min(cell, next.cells.length - 1), dirty: isNew || !sameValue(next, saved) });
  const setLayout = (layout: LayoutId) => {
    const next = relayout(draft, session.spare, layout);
    change(next.screen, selected, next.spare);
  };
  const select = (cell: number) => setSession({ ...session, cell });
  const discard = () => {
    if (isNew || !saved) setSession(null);
    else setSession({ draft: saved, isNew: false, dirty: false, spare: [], cell: Math.min(selected, saved.cells.length - 1) });
  };
  const save = async () => {
    const screen = screenSchema.parse(draft);
    if (await act(() => api.saveScreen(screen), "Screen saved")) setSession({ draft: screen, isNew: false, dirty: false, cell: selected, spare: [] });
  };

  return (
    <div className="mx-auto max-w-6xl pb-8">
      <div className="sticky top-0 z-10 flex min-h-26 content-center sm:min-h-16 flex-wrap items-center gap-x-3 gap-y-2 border-b bg-background px-4 py-3 sm:px-6">
        <Button type="button" variant="ghost" size="icon" aria-label="Back to screens" onClick={() => (dirty ? setLeaving(true) : setSession(null))}>
          <ArrowLeft aria-hidden />
        </Button>
        <div className="min-w-0 flex-1 basis-40">
          <input
            aria-label="Screen name"
            aria-invalid={problems.name ? true : undefined}
            aria-describedby={problems.name ? "screen-name-problem" : undefined}
            value={draft.name}
            maxLength={60}
            onChange={(e) => change({ ...draft, name: e.target.value })}
            className="w-full rounded-sm border-b border-transparent bg-transparent font-display text-3xl leading-tight font-semibold outline-none hover:border-input focus-visible:border-primary aria-invalid:border-destructive"
          />
          {problems.name && <p id="screen-name-problem" className="text-sm text-destructive">{problems.name}</p>}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <p role="status" className="mr-1 flex items-center gap-2 text-sm text-muted-foreground">
            {dirty && <span aria-hidden className="size-2 rounded-full bg-primary" />}
            {invalid ? "Fix the marked field to save" : dirty ? "Unsaved changes" : "Saved"}
          </p>
          <Button type="button" variant="ghost" size="sm" disabled={!dirty} onClick={discard}>Discard</Button>
          <Button type="button" size="sm" disabled={!dirty || invalid} onClick={() => void save()}>Save</Button>
        </div>
      </div>

      <div className="flex flex-col gap-5 px-4 pt-4 sm:px-6 lg:grid lg:gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Stage screen={draft} panels={panels} current={current} names={names} selected={selected}
          onPanel={setPanelId} onSelect={select} onChange={(next) => change(next)}
          onLayout={setLayout} hidden={session.spare.filter(Boolean).length} />
        <CellPanel screen={draft} names={names} selected={selected} problems={problems} onSelect={select} onChange={change} />
      </div>

      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Leave without saving?"
        description={isNew ? "This new screen has not been saved yet." : `Your changes to ${saved?.name ?? "this screen"} will be lost.`}
        confirmLabel="Discard changes"
        onConfirm={() => setSession(null)}
      />
    </div>
  );
}
