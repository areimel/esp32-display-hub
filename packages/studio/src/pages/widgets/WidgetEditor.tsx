import { useState } from "react";
import { sameValue, savedWidgetSchema, widgetUses, type SavedWidget } from "@display-hub/core";
import { useAction, useHub } from "@/app/hub";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/ui/button";
import { draftCopy, draftProblems } from "./draft";
import { WidgetOptions } from "./options/WidgetOptions";
import { PreviewStage } from "./PreviewStage";
import { setWidgetSession, type ReturnTo } from "./session";
import { useReturn } from "./useReturn";
import { count, isUsed } from "./uses";
import { WidgetHeading } from "./WidgetHeading";

/** Name and options beside a live preview. `saved` is missing for a new widget. */
export function WidgetEditor({ draft, saved, isNew, dirty, returnTo }:
  { draft: SavedWidget; saved?: SavedWidget; isNew: boolean; dirty: boolean; returnTo?: ReturnTo }) {
  const { api, state } = useHub();
  const run = useAction();
  const goBack = useReturn(returnTo);
  const [leaving, setLeaving] = useState<"back" | "cancel" | null>(null);
  const [busy, setBusy] = useState(false);

  const taken = state.library.widgets.filter((w) => w.id !== draft.id).map((w) => w.name);
  const problems = draftProblems(draft, taken, saved?.name);
  const invalid = Object.keys(problems).length > 0;
  const optionProblems = Object.fromEntries(Object.entries(problems)
    .filter(([key]) => key.startsWith("widget.")).map(([key, text]) => [key.slice("widget.".length), text]));
  const uses = widgetUses(state.library, draft.id);
  const used = isUsed(uses);
  const places = [
    uses.playlists.length ? count(uses.playlists.length, "playlist") : "",
    uses.devices.length ? count(uses.devices.length, "display") : "",
  ].filter(Boolean).join(" and ");

  const change = (next: SavedWidget) =>
    setWidgetSession({ draft: next, isNew, mode: "edit", dirty: isNew || !sameValue(next, saved), returnTo });
  const view = (next: SavedWidget) => setWidgetSession({ draft: next, isNew: false, mode: "view", dirty: false });
  const leave = (to: "back" | "cancel") => {
    if (returnTo) void goBack(null);
    else if (to === "cancel" && saved) view(saved);
    else setWidgetSession(null);
  };
  const askToLeave = (to: "back" | "cancel") => (dirty ? setLeaving(to) : leave(to));
  const save = async (next: SavedWidget, message: string) => {
    const parsed = savedWidgetSchema.parse(next);
    setBusy(true);
    if (await run(() => api.saveWidget(parsed), message)) {
      if (returnTo) await goBack(parsed.id);
      else view(parsed);
    }
    setBusy(false);
  };
  const saveCopy = () => {
    const names = state.library.widgets.map((w) => w.name);
    void save(draftCopy(draft, saved!, crypto.randomUUID(), names), "Saved as a copy");
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <WidgetHeading
        type={draft.widget.type}
        onBack={() => askToLeave("back")}
        actions={
          <>
            <p role="status" className="mr-1 text-sm text-muted-foreground">
              {invalid ? "Fix the marked field to save" : dirty ? "Unsaved changes" : isNew ? "Not saved yet" : "No changes"}
            </p>
            <Button variant="ghost" size="sm" onClick={() => askToLeave("cancel")}>Cancel</Button>
            {used && saved && (
              <Button variant="outline" size="sm" disabled={busy || !dirty || Object.keys(optionProblems).length > 0 || !draft.name.trim()} onClick={saveCopy}>
                Save as a copy
              </Button>
            )}
            <Button size="sm" disabled={busy || invalid || !(dirty || isNew)} onClick={() => void save(draft, "Widget saved")}>Save</Button>
          </>
        }
      >
        <input
          aria-label="Widget name"
          aria-invalid={problems.name ? true : undefined}
          aria-describedby={problems.name ? "widget-name-problem" : undefined}
          value={draft.name}
          maxLength={60}
          onChange={(e) => change({ ...draft, name: e.target.value })}
          className="w-full rounded-sm border-b border-input bg-transparent font-display text-3xl leading-tight font-semibold outline-none focus-visible:border-primary aria-invalid:border-destructive"
        />
        {problems.name && <p id="widget-name-problem" className="text-sm text-destructive">{problems.name}</p>}
      </WidgetHeading>

      {used && (
        <p className="text-sm text-muted-foreground">
          Saving changes this widget everywhere it is used ({places}). "Save as a copy" leaves those as they are.
        </p>
      )}
      {!isNew && !saved && <p role="status" className="text-sm text-destructive">This widget was deleted elsewhere. Saving puts it back.</p>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <PreviewStage saved={draft} />
        <section aria-label="Options" className="min-w-0 space-y-4">
          <WidgetOptions widget={draft.widget} onChange={(widget) => change({ ...draft, widget })} problems={optionProblems} />
        </section>
      </div>

      <ConfirmDialog
        open={leaving !== null}
        onOpenChange={(open) => { if (!open) setLeaving(null); }}
        title="Leave without saving?"
        description={isNew ? "This new widget has not been saved yet." : `Your changes to ${saved?.name ?? "this widget"} will be lost.`}
        confirmLabel="Discard changes"
        onConfirm={() => { if (leaving) leave(leaving); }}
      />
    </div>
  );
}
