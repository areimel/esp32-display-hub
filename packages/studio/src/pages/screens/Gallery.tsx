import { Copy, PanelsTopLeft, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { LAYOUTS, type LayoutId, type Screen } from "@display-hub/core";
import { useAction, useHub } from "@/app/hub";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { previewPanels } from "@/components/panels";
import { ScreenPreview } from "@/components/ScreenPreview";
import { Button } from "@/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";
import { copyScreen, newScreen, playlistsUsing } from "./draft";
import { NewScreenDialog } from "./NewScreenDialog";
import { setSession } from "./session";

const listNames = (names: string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(names);

export function Gallery() {
  const { api, state } = useHub();
  const act = useAction();
  const { screens, playlists } = state.library;
  const panels = previewPanels(state);
  const [panelId, setPanelId] = useState(panels[0]!.id);
  const [creating, setCreating] = useState(false);
  const current = panels.find((p) => p.id === panelId) ?? panels[0]!;
  const names = screens.map((s) => s.name);

  const open = (screen: Screen, isNew = false) => setSession({ draft: screen, isNew, dirty: isNew, cell: 0, spare: [] });
  const create = (layout: LayoutId) => {
    setCreating(false);
    open(newScreen(crypto.randomUUID(), layout, names), true);
  };
  const newButton = <Button type="button" onClick={() => setCreating(true)}><Plus aria-hidden />New screen</Button>;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Screens"
        description="What your displays can show."
        actions={
          <>
            <Select value={current.id} onValueChange={setPanelId}>
              <SelectTrigger aria-label="Preview as display" className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>{panels.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}</SelectContent>
            </Select>
            {newButton}
          </>
        }
      />

      {screens.length === 0 ? (
        <EmptyState icon={<PanelsTopLeft />} title="No screens yet" action={newButton}>
          Make one with a clock, the weather or your own words, then add it to a playlist.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-x-5 gap-y-8">
          {screens.map((screen) => {
            const used = playlistsUsing(playlists, screen.id).map((p) => p.name);
            return (
              <li key={screen.id} className="group flex flex-col gap-2">
                <button type="button" onClick={() => open(screen)} aria-label={`Edit ${screen.name}`}
                  className="flex h-56 items-center justify-center rounded-lg bg-black/35 p-4 outline-none transition-colors hover:bg-black/60 focus-visible:ring-[3px] focus-visible:ring-ring">
                  <span className="pointer-events-none w-full"><ScreenPreview screen={screen} panel={current.panel} maxHeight={176} maxWidth={300} /></span>
                </button>
                <div className="flex items-start gap-1">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-xl leading-tight font-semibold">{screen.name}</h2>
                    <p className="truncate text-sm text-muted-foreground">{LAYOUTS[screen.layout].label}</p>
                    <p className="truncate text-sm text-muted-foreground" title={used.join(", ")}>
                      {used.length ? `In ${listNames(used)}` : "Not in a playlist"}
                    </p>
                  </div>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Duplicate ${screen.name}`} title="Duplicate"
                    onClick={() => void act(() => api.saveScreen(copyScreen(screen, crypto.randomUUID(), names)), "Screen duplicated")}>
                    <Copy aria-hidden />
                  </Button>
                  <ConfirmDialog
                    trigger={<Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete ${screen.name}`} title="Delete"><Trash2 aria-hidden /></Button>}
                    title={`Delete ${screen.name}?`}
                    description={used.length
                      ? `It will also be removed from ${used.length === 1 ? "the playlist" : "the playlists"} ${listNames(used)}. This cannot be undone.`
                      : "No playlist uses it. This cannot be undone."}
                    confirmLabel="Delete screen"
                    onConfirm={() => void act(() => api.deleteScreen(screen.id), "Screen deleted")}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <NewScreenDialog open={creating} panel={current.panel} onOpenChange={setCreating} onPick={create} />
    </div>
  );
}
