import { useId } from "react";
import type { Playlist } from "@display-hub/core";
import { useAction, useHub } from "@/app/hub";
import { Switch } from "@/ui/switch";

export function DisplayAssignments({ playlist }: { playlist: Playlist }) {
  const { api, state } = useHub();
  const act = useAction();
  const id = useId();
  const { devices, playlists } = state.library;

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-2">
      <h3 id={`${id}-title`} className="font-display text-xl font-semibold">Play on</h3>
      {devices.length === 0 ? (
        <p className="text-sm text-muted-foreground">No displays are paired yet. Pair one on the Devices page.</p>
      ) : (
        <ul className="divide-y border-y">
          {devices.map((device) => {
            const on = device.playlistId === playlist.id;
            const other = playlists.find((p) => p.id === device.playlistId && !on);
            const offline = state.status[device.id]?.link !== "online";
            return (
              <li key={device.id} className="flex items-center gap-3 py-2.5">
                <label htmlFor={`${id}-${device.id}`} className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{device.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {[on ? "Playing this" : other ? `Playing ${other.name}` : "Nothing to play", offline && "offline"].filter(Boolean).join(", ")}
                  </span>
                </label>
                <Switch id={`${id}-${device.id}`} checked={on}
                  onCheckedChange={(checked) => void act(() => api.updateDevice(device.id, { playlistId: checked ? playlist.id : null }))} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
