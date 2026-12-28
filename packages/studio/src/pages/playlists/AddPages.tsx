import { useState, type ReactNode } from "react";
import { MAX_PAGES, newPage, widgetPages, type Page, type Panel, type Playlist } from "@display-hub/core";
import { Plus } from "lucide-react";
import { WidgetPickerDialog } from "@/components/WidgetPickerDialog";
import { Button } from "@/ui/button";
import { appendPage } from "./editing";

/**
 * "Add page" for an empty one, "Add widgets" for a full page of each widget picked. The buttons move
 * about as pages appear, so the picker is returned apart, to be placed where it stays mounted.
 */
export function useAddPages({ playlist, panel, onChange, onSelect }: {
  playlist: Playlist;
  panel: Panel;
  onChange: (change: (current: Playlist) => Playlist) => void;
  onSelect: (pageId: string) => void;
}): { buttons: ReactNode; picker: ReactNode } {
  const [picking, setPicking] = useState(false);
  const full = playlist.pages.length >= MAX_PAGES;

  const add = (page: Page) => {
    onChange((current) => appendPage(current, page));
    onSelect(page.id);
  };

  const buttons = (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" disabled={full} onClick={() => add(newPage(crypto.randomUUID()))}>
        <Plus aria-hidden />Add page
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={full} onClick={() => setPicking(true)}>
        <Plus aria-hidden />Add widgets
      </Button>
    </div>
  );
  const picker = (
    <WidgetPickerDialog open={picking} onOpenChange={setPicking} multiple panel={panel} title="Add widgets"
      returnTo={{ kind: "page", playlistId: playlist.id }}
      onPick={(widgetId) => add(widgetPages([widgetId], () => crypto.randomUUID())[0]!)} />
  );
  return { buttons, picker };
}
