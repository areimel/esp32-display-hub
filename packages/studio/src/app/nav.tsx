import { LayoutGrid, ListVideo, MonitorSmartphone, Settings, SquarePlus } from "lucide-react";
import { cn } from "@/lib/utils";

export const pages = [
  { id: "devices", label: "Devices", icon: MonitorSmartphone },
  { id: "add", label: "Add Device", icon: SquarePlus },
  { id: "widgets", label: "Widgets", icon: LayoutGrid },
  { id: "playlists", label: "Playlists", icon: ListVideo },
  { id: "settings", label: "Settings", icon: Settings },
] as const;
export type PageId = (typeof pages)[number]["id"];

export function pageFromHash(hash: string): PageId {
  if (hash === "#screens") return "widgets"; // what Widgets used to be called
  return pages.find((p) => `#${p.id}` === hash)?.id ?? "devices";
}

/** Goes to a page from anywhere; the app follows the address. */
export function navigate(page: PageId): void {
  window.location.hash = page;
}

/** An icon rail on the left; a bar along the bottom on phone-size widths, where Settings joins it. */
export function Nav({ current, onSelect }: { current: PageId; onSelect: (page: PageId) => void }) {
  return (
    <nav aria-label="Main" className="flex shrink-0 border-t bg-card pb-[env(safe-area-inset-bottom)] sm:w-[76px] sm:flex-col sm:border-t-0 sm:border-r sm:pt-3 sm:pb-3">
      {pages.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={current === id ? "page" : undefined}
          onClick={() => onSelect(id)}
          className={cn(
            "relative flex flex-1 flex-col items-center gap-1 py-2.5 text-center text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:flex-none sm:py-3",
            id === "settings" && "sm:hidden", // the title bar has it at this width
            current === id && "text-foreground after:absolute after:inset-x-5 after:top-0 after:h-0.5 after:bg-primary sm:bg-accent/60 sm:after:inset-x-auto sm:after:inset-y-0 sm:after:left-0 sm:after:h-auto sm:after:w-0.5",
          )}
        >
          <Icon aria-hidden className={cn("size-5", current === id && "text-primary")} />
          {label}
        </button>
      ))}
    </nav>
  );
}
