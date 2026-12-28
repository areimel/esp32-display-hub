import { useCallback } from "react";
import type { Playlist } from "@display-hub/core";
import { useAction, useHub } from "@/app/hub";

/** Edits run one after another, so each starts from what the last one saved. */
let queue: Promise<unknown> = Promise.resolve();

/** Changes the playlist as the hub has it now, and saves it. Resolves to whether it worked. */
export function useEditPlaylist(id: string): (change: (current: Playlist) => Playlist) => Promise<boolean> {
  const { api } = useHub();
  const act = useAction();
  return useCallback((change) => {
    const result = queue.then(() => act(async () => {
      const current = (await api.getState()).library.playlists.find((p) => p.id === id);
      if (current) await api.savePlaylist(change(current));
    }));
    queue = result;
    return result;
  }, [api, act, id]);
}
