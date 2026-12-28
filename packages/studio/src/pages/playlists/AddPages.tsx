import { useState } from "react";
import { addPages, MAX_PAGES, newPage, widgetPages, type Page, type Panel, type Playlist } from "@display-hub/core";
import { Plus } from "lucide-react";
import { WidgetPickerDialog } from "@/components/WidgetPickerDialog";
import { Button } from "@/ui/button";

/** "Add page" for an empty one, "Add widgets" for a full page of each widget picked. */
export function AddPages({ playlist, panel, onChange, onSelect }: {
  playlist: Playlist;
  panel: Panel;
  onChange: (change: (current: Playlist) => Playlist) => void;
  onSelect: (pageId: string) => void;
}) {
  const [picking, setPicking] = useState(false);
  const full = playlist.pages.length >= MAX_PAGES;

  const add = (page: Page) => {
    onChange((current) => {
      if (current.pages.length >= MAX_PAGES) throw new Error(`A playlist holds ${MAX_PAGES} pages at most.`);
      return addPages(current, [page]);
    });
    onSelect(page.id);
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" disabled={full} onClick={() => add(newPage(crypto.randomUUID()))}>
        <Plus aria-hidden />Add page
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={full} onClick={() => setPicking(true)}>
        <Plus aria-hidden />Add widgets
      </Button>
      <WidgetPickerDialog open={picking} onOpenChange={setPicking} multiple panel={panel} title="Add widgets"
        onPick={(widgetId) => add(widgetPages([widgetId], () => crypto.randomUUID())[0]!)} />
    </div>
  );
}
