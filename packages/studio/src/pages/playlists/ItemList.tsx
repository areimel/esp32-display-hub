import { useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import type { Panel, PlaylistItem, Screen } from "@display-hub/core";
import { ScreenPreview } from "@/components/ScreenPreview";
import { Button } from "@/ui/button";
import { cn } from "@/lib/utils";
import { DurationControl } from "./DurationControl";
import { moveItem } from "./logic";

/** The screens of a playlist in order: drag a row, or use its arrow buttons. */
export function ItemList({ items, screens, panel, onChange }:
  { items: PlaylistItem[]; screens: Screen[]; panel: Panel; onChange: (items: PlaylistItem[]) => void }) {
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const nameOf = (item: PlaylistItem) => screens.find((s) => s.id === item.screenId)?.name ?? "Missing screen";

  const move = (from: number, to: number) => {
    const item = items[from];
    if (!item || to < 0 || to >= items.length || from === to) return;
    onChange(moveItem(items, from, to));
    setAnnouncement(`${nameOf(item)} moved to position ${to + 1} of ${items.length}`);
  };

  return (
    <>
      <ol className="divide-y border-y">
        {items.map((item, i) => {
          const name = nameOf(item);
          const target = drag && drag.over === i && drag.from !== i;
          return (
            <li
              key={item.id}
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
                "grid grid-cols-[auto_6rem_minmax(0,1fr)_auto] items-center gap-x-2 sm:gap-x-3 gap-y-2 py-3 sm:grid-cols-[auto_auto_7.5rem_minmax(0,1fr)_auto]",
                drag?.from === i && "opacity-40",
                target && (drag.from > i ? "shadow-[inset_0_2px_0_var(--primary)]" : "shadow-[inset_0_-2px_0_var(--primary)]"),
              )}
            >
              <span
                draggable
                aria-hidden
                title="Drag to reorder"
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", item.id);
                  const row = e.currentTarget.closest("li");
                  if (row) e.dataTransfer.setDragImage(row, 16, 16);
                  setDrag({ from: i, over: i });
                }}
                onDragEnd={() => setDrag(null)}
                className="hidden cursor-grab text-muted-foreground hover:text-foreground sm:block"
              >
                <GripVertical className="size-5" />
              </span>
              <span className="w-6 text-center font-display text-2xl font-medium text-muted-foreground tabular-nums">{i + 1}</span>
              <span className="pointer-events-none flex items-center">
                <ScreenPreview screen={screens.find((s) => s.id === item.screenId) ?? null} panel={panel} maxWidth={90} maxHeight={60} />
              </span>
              <div className="min-w-0 space-y-1.5">
                <p className="truncate font-display text-lg leading-tight font-semibold">{name}</p>
                <DurationControl seconds={item.seconds} label={name}
                  onChange={(seconds) => onChange(items.map((x) => (x.id === item.id ? { ...x, seconds } : x)))} />
              </div>
              <div className="col-span-full flex justify-end sm:col-span-1">
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                  <ArrowUp aria-hidden />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${name} down`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>
                  <ArrowDown aria-hidden />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${name} from the playlist`} onClick={() => onChange(items.filter((x) => x.id !== item.id))}>
                  <X aria-hidden />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="sr-only">{announcement}</p>
    </>
  );
}
