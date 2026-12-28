import { useEffect, useState } from "react";
import { ArrowLeft, Copy, Trash2 } from "lucide-react";
import { copyName, copyPlaylist, devicesPlaying, type Playlist } from "@display-hub/core";
import { useAction, useHub } from "@/app/hub";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { OverflowMenu } from "@/components/OverflowMenu";
import { previewPanels } from "@/components/panels";
import { ShowOnDialog } from "@/components/ShowOnDialog";
import { Button } from "@/ui/button";
import { useAddPages } from "./AddPages";
import { repeatLine, updatePage } from "./editing";
import { PageEditor } from "./PageEditor";
import { PageList } from "./PageList";
import { select, selection } from "./selection";
import { useEditPlaylist } from "./useEditPlaylist";

/** Every change here is saved as it is made. */
export function PlaylistEditor({ playlist, onBack, onSelect }:
  { playlist: Playlist; onBack: () => void; onSelect: (id: string) => void }) {
  const { api, state } = useHub();
  const act = useAction();
  const edit = useEditPlaylist(playlist.id);
  const { playlists, devices } = state.library;
  const [name, setName] = useState(playlist.name);
  useEffect(() => setName(playlist.name), [playlist.name]);
  const [pageId, setPageId] = useState(() => selection().pageId);
  const selectPage = (id: string) => {
    if (id !== selection().pageId) select({ pageId: id, cell: 0 });
    setPageId(id);
  };
  const [showOn, setShowOn] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const page = playlist.pages.find((p) => p.id === pageId) ?? playlist.pages[0];
  const playing = devicesPlaying(devices, playlist.id);
  const preview = playing[0] ? { label: playing[0].name, panel: playing[0].panel } : previewPanels(state)[0]!;
  const list = new Intl.ListFormat("en");

  const rename = () => {
    const trimmed = name.trim();
    if (!trimmed) setName(playlist.name);
    else if (trimmed !== playlist.name) void edit((p) => ({ ...p, name: trimmed }));
  };
  const duplicate = async () => {
    const copy = copyPlaylist(playlist, copyName(playlist.name, playlists.map((p) => p.name)), () => crypto.randomUUID());
    if (await act(() => api.savePlaylist(copy), "Playlist duplicated")) onSelect(copy.id);
  };
  const add = useAddPages({ playlist, panel: preview.panel, onChange: (change) => void edit(change), onSelect: selectPage });

  return (
    <div className="@container min-w-0 space-y-5">
      <div className="space-y-1 border-b pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="icon" className="md:hidden" aria-label="Back to all playlists" onClick={onBack}>
            <ArrowLeft aria-hidden />
          </Button>
          <input aria-label="Playlist name" value={name} maxLength={60}
            onChange={(e) => setName(e.target.value)} onBlur={rename}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setName(playlist.name);
            }}
            className="min-w-40 flex-1 rounded-sm border-b border-transparent bg-transparent font-display text-3xl leading-tight font-semibold outline-none hover:border-input focus-visible:border-primary" />
          <Button type="button" variant="outline" onClick={() => setShowOn(true)}>Show on...</Button>
          <OverflowMenu label={`More for ${playlist.name}`} items={[
            { label: "Duplicate", icon: Copy, onSelect: () => void duplicate() },
            { label: "Delete", icon: Trash2, destructive: true, onSelect: () => setDeleting(true) },
          ]} />
        </div>
        <p className="text-sm text-muted-foreground">
          {[repeatLine(playlist), playing.length > 0 && `on ${list.format(playing.map((d) => d.name))}`].filter(Boolean).join(" · ")}
        </p>
      </div>

      {!page ? (
        <EmptyState title="Nothing to show yet" action={add.buttons}>
          Add an empty page to lay out, or pick widgets to get one full page each.
        </EmptyState>
      ) : (
        <div className="grid gap-6 @2xl:grid-cols-[17rem_minmax(0,1fr)]">
          <section aria-label="Pages" className="min-w-0 space-y-3">
            <h2 className="text-xs font-medium text-muted-foreground">Pages</h2>
            <PageList pages={playlist.pages} panel={preview.panel} selectedId={page.id} onSelect={selectPage}
              onChange={(change) => void edit(change)} />
            {add.buttons}
          </section>
          <PageEditor key={page.id} playlistId={playlist.id} page={page} panel={preview.panel} panelLabel={preview.label}
            onChange={(change) => void edit((p) => updatePage(p, page.id, change))} />
        </div>
      )}

      {add.picker}
      <ShowOnDialog open={showOn} onOpenChange={setShowOn} target={{ kind: "playlist", id: playlist.id }} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${playlist.name}?`}
        description={playing.length
          ? `${list.format(playing.map((d) => d.name))} will be left with nothing to show. The widgets are kept.`
          : "The widgets in it are kept. This cannot be undone."}
        confirmLabel="Delete playlist"
        onConfirm={() => void act(() => api.deletePlaylist(playlist.id), "Playlist deleted")}
      />
    </div>
  );
}
