import { useState } from "react";
import { ListVideo, Plus } from "lucide-react";
import { useAction, useHub } from "@/app/hub";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/ui/button";
import { cn } from "@/lib/utils";
import { uniqueName } from "../screens/draft";
import { devicesPlaying, formatDuration, loopSeconds } from "./logic";
import { PlaylistEditor } from "./PlaylistEditor";

export function PlaylistsPage() {
  const { api, state } = useHub();
  const act = useAction();
  const { playlists, devices } = state.library;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // On a phone the list and the editor take turns; wider windows show both, with the first one open.
  const selected = playlists.find((p) => p.id === selectedId) ?? null;
  const shown = selected ?? playlists[0] ?? null;

  const create = async () => {
    const playlist = { id: crypto.randomUUID(), name: uniqueName("New playlist", playlists.map((p) => p.name)), items: [] };
    if (await act(() => api.savePlaylist(playlist))) setSelectedId(playlist.id);
  };
  const newButton = <Button type="button" onClick={() => void create()}><Plus aria-hidden />New playlist</Button>;

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Playlists" description="Screens that take turns on a display. Changes save as you make them." actions={newButton}
        className={cn(selected && "max-md:hidden")} />
      {!shown ? (
        <EmptyState icon={<ListVideo />} title="No playlists yet" action={newButton}>
          A playlist shows your screens one after another on the displays you choose.
        </EmptyState>
      ) : (
        <div className="grid gap-6 md:grid-cols-[14rem_minmax(0,1fr)]">
          <ul aria-label="Playlists" className={cn("divide-y self-start border-y", selected && "max-md:hidden")}>
            {playlists.map((p) => {
              const playing = devicesPlaying(devices, p.id).map((d) => d.name);
              return (
                <li key={p.id}>
                  <button type="button" aria-current={p.id === shown.id ? "true" : undefined} onClick={() => setSelectedId(p.id)}
                    className={cn("w-full border-l-2 border-transparent px-3 py-2.5 text-left outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                      p.id === shown.id && "md:border-primary md:bg-accent")}>
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-display text-xl font-semibold">{p.name}</span>
                      <span className="shrink-0 font-display text-base text-muted-foreground">{p.items.length ? formatDuration(loopSeconds(p)) : "Empty"}</span>
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">{playing.length ? `On ${playing.join(", ")}` : "Not playing anywhere"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className={cn("min-w-0", !selected && "max-md:hidden")}>
            <PlaylistEditor key={shown.id} playlist={shown} onBack={() => setSelectedId(null)} onSelect={setSelectedId} />
          </div>
        </div>
      )}
    </div>
  );
}
