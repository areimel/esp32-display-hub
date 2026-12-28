import { useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { moveItem, pageLabel, pageScene, type Page, type Panel, type Playlist } from "@display-hub/core";
import { useHub } from "@/app/hub";
import { ScenePreview } from "@/components/ScenePreview";
import { Button } from "@/ui/button";
import { cn } from "@/lib/utils";
import { DurationControl } from "./DurationControl";
import { updatePage } from "./editing";

/** The pages of a playlist in order: drag a row, or use its arrow buttons. */
export function PageList({ pages, panel, selectedId, onSelect, onChange }: {
  pages: readonly Page[];
  panel: Panel;
  selectedId: string;
  onSelect: (pageId: string) => void;
  onChange: (change: (current: Playlist) => Playlist) => void;
}) {
  const { state } = useHub();
  const { library } = state;
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const move = (from: number, to: number) => {
    const page = pages[from];
    if (!page || to < 0 || to >= pages.length || from === to) return;
    onChange((current) => ({ ...current, pages: moveItem(current.pages, current.pages.findIndex((p) => p.id === page.id), to) }));
    setAnnouncement(`${pageLabel(library, page)} moved to position ${to + 1} of ${pages.length}`);
  };

  return (
    <>
      <ol className="space-y-1">
        {pages.map((page, i) => {
          const label = pageLabel(library, page);
          const name = `page ${i + 1}, ${label}`;
          const current = page.id === selectedId;
          const target = drag && drag.over === i && drag.from !== i;
          return (
            <li
              key={page.id}
              onDragOver={(e) => {
                if (!drag) return;
                e.preventDefault();
                if (drag.over !== i) setDrag({ ...drag, over: i });
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (drag) move(drag.from, i);
                setDrag(null);
              }}
              className={cn(
                "space-y-1.5 rounded-md border border-transparent p-2",
                current && "border-primary bg-accent",
                drag?.from === i && "opacity-40",
                target && (drag.from > i ? "shadow-[inset_0_2px_0_var(--primary)]" : "shadow-[inset_0_-2px_0_var(--primary)]"),
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  draggable
                  aria-hidden
                  title="Drag to reorder"
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", page.id);
                    const row = e.currentTarget.closest("li");
                    if (row) e.dataTransfer.setDragImage(row, 16, 16);
                    setDrag({ from: i, over: i });
                  }}
                  onDragEnd={() => setDrag(null)}
                  className="hidden cursor-grab text-muted-foreground hover:text-foreground sm:block"
                >
                  <GripVertical className="size-5" />
                </span>
                <button type="button" aria-label={`Edit ${name}`} aria-current={current ? "true" : undefined} onClick={() => onSelect(page.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60">
                  <span className="w-5 shrink-0 text-center font-display text-xl font-medium text-muted-foreground tabular-nums">{i + 1}</span>
                  <span className="pointer-events-none flex w-22 shrink-0 items-center">
                    <ScenePreview scene={pageScene(library, page)} label={label} panel={panel} maxWidth={68} maxHeight={50} />
                  </span>
                  <span className="min-w-0 truncate font-display text-lg leading-tight font-semibold">{label}</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                {pages.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span aria-hidden className="text-xs text-muted-foreground">Show for</span>
                    <DurationControl seconds={page.seconds} label={name}
                      onChange={(seconds) => onChange((now) => updatePage(now, page.id, (p) => ({ ...p, seconds })))} />
                  </div>
                )}
                <div className="ml-auto flex">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${name} up`} className="aria-disabled:opacity-50" aria-disabled={i === 0} onClick={() => move(i, i - 1)}>
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${name} down`} className="aria-disabled:opacity-50" aria-disabled={i === pages.length - 1} onClick={() => move(i, i + 1)}>
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${name} from the playlist`}
                    onClick={() => onChange((now) => ({ ...now, pages: now.pages.filter((p) => p.id !== page.id) }))}>
                    <X aria-hidden />
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="sr-only">{announcement}</p>
    </>
  );
}
