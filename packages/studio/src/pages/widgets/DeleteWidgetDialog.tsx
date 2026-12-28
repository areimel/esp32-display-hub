import { deletionEffects, type SavedWidget } from "@display-hub/core";
import { useAction, useHub } from "@/app/hub";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { count, listNames } from "./uses";

/** Asks before deleting, naming every playlist, page and display it changes. */
export function DeleteWidgetDialog({ widget, onClose }: { widget: SavedWidget; onClose: () => void }) {
  const { api, state } = useHub();
  const run = useAction();
  const { playlists, devices } = deletionEffects(state.library, widget.id);
  const removed = playlists.filter((p) => p.pagesRemoved > 0);

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={`Delete ${widget.name}?`}
      description={
        <>
          {playlists.length > 0 && <span className="block">It is taken out of {listNames(playlists.map((p) => p.playlist.name))}.</span>}
          {removed.length > 0 && (
            <span className="block">
              Pages with nothing else on them are removed: {listNames(removed.map((p) => `${count(p.pagesRemoved, "page")} from ${p.playlist.name}`))}.
            </span>
          )}
          {devices.length > 0 && <span className="block">Left with nothing to show: {listNames(devices.map((d) => d.name))}.</span>}
          <span className="block">
            {playlists.length || devices.length ? "This cannot be undone." : "Nothing uses it. This cannot be undone."}
          </span>
        </>
      }
      confirmLabel="Delete widget"
      onConfirm={() => void run(() => api.deleteWidget(widget.id), "Widget deleted")}
    />
  );
}
