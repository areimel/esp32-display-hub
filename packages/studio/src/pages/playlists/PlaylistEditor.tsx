import { useEffect, useState } from "react";
import { ArrowLeft, Copy, Trash2 } from "lucide-react";
import type { Playlist } from "@display-hub/core";
import { useAction, useHub } from "@/app/hub";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { previewPanels } from "@/components/panels";
import { Button } from "@/ui/button";
import { uniqueName } from "../screens/draft";
import { AddScreensDialog } from "./AddScreensDialog";
import { DisplayAssignments } from "./DisplayAssignments";
import { ItemList } from "./ItemList";
import { addScreens, copyPlaylist, devicesPlaying, formatDuration, loopSeconds, MAX_ITEMS } from "./logic";

/** Every change here is saved as it is made. */
export function PlaylistEditor({ playlist, onBack, onSelect }:
  { playlist: Playlist; onBack: () => void; onSelect: (id: string) => void }) {
  const { api, state } = useHub();
  const act = useAction();
  const { screens, playlists, devices } = state.library;
  const panel = previewPanels(state)[0]!.panel;
  const [name, setName] = useState(playlist.name);
  useEffect(() => setName(playlist.name), [playlist.name]);
  const save = (next: Playlist) => act(() => api.savePlaylist(next));
  const rename = () => {
    const trimmed = name.trim();
    if (!trimmed) setName(playlist.name);
    else if (trimmed !== playlist.name) void save({ ...playlist, name: trimmed });
  };
  const playing = devicesPlaying(devices, playlist.id);
  const duplicate = async () => {
    const copy = copyPlaylist(playlist, uniqueName(`${playlist.name.slice(0, 55)} copy`, playlists.map((p) => p.name)), () => crypto.randomUUID());
    if (await act(() => api.savePlaylist(copy), "Playlist duplicated")) onSelect(copy.id);
  };
  const add = <AddScreensDialog screens={screens} panel={panel} disabled={playlist.items.length >= MAX_ITEMS}
    onAdd={(ids) => void save(addScreens(playlist, ids, () => crypto.randomUUID()))} />;

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex items-center gap-1">
        <Button type="button" variant="ghost" size="icon" className="md:hidden" aria-label="Back to all playlists" onClick={onBack}>
          <ArrowLeft aria-hidden />
        </Button>
        <input aria-label="Playlist name" value={name} maxLength={60}
          onChange={(e) => setName(e.target.value)} onBlur={rename}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setName(playlist.name);
          }}
          className="min-w-0 flex-1 rounded-sm border-b border-transparent bg-transparent font-display text-3xl leading-tight font-semibold outline-none hover:border-input focus-visible:border-primary" />
        <Button type="button" variant="ghost" size="icon" aria-label={`Duplicate ${playlist.name}`} title="Duplicate" onClick={() => void duplicate()}>
          <Copy aria-hidden />
        </Button>
        <ConfirmDialog
          trigger={<Button type="button" variant="ghost" size="icon" aria-label={`Delete ${playlist.name}`} title="Delete"><Trash2 aria-hidden /></Button>}
          title={`Delete ${playlist.name}?`}
          description={playing.length
            ? `${new Intl.ListFormat("en").format(playing.map((d) => d.name))} will be left with nothing to play. The screens are kept.`
            : "The screens in it are kept. This cannot be undone."}
          confirmLabel="Delete playlist"
          onConfirm={() => void act(() => api.deletePlaylist(playlist.id), "Playlist deleted")}
        />
      </div>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <section aria-label="Screens in this playlist" className="min-w-0 space-y-3">
          {playlist.items.length === 0 ? (
            <EmptyState title="Nothing to play yet" action={add}>Add the screens to show, in the order you want them.</EmptyState>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                  <span className="font-display text-2xl font-semibold text-foreground">{formatDuration(loopSeconds(playlist))}</span> for one time round
                </p>
                {add}
              </div>
              <ItemList items={playlist.items} screens={screens} panel={panel} onChange={(items) => void save({ ...playlist, items })} />
            </>
          )}
        </section>
        <DisplayAssignments playlist={playlist} />
      </div>
    </div>
  );
}
