import { applyReturn } from "@/pages/playlists/editing";
import { select } from "@/pages/playlists/selection";
import { useEditPlaylist } from "@/pages/playlists/useEditPlaylist";
import { navigate } from "@/app/nav";
import { setWidgetSession, type ReturnTo } from "./session";

/** Goes back to what asked for a new widget, giving it the widget if one was saved. */
export function useReturn(to: ReturnTo | undefined): (widgetId: string | null) => Promise<void> {
  const edit = useEditPlaylist(to?.playlistId ?? "");
  return async (widgetId) => {
    if (!to) return;
    const newPageId = crypto.randomUUID();
    if (widgetId) await edit((playlist) => applyReturn(playlist, to, widgetId, newPageId));
    if (to.kind === "cell") select({ playlistId: to.playlistId, pageId: to.pageId, cell: to.cell });
    else select({ playlistId: to.playlistId, ...(widgetId && { pageId: newPageId, cell: 0 }) });
    setWidgetSession(null);
    navigate("playlists");
  };
}
