import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// A column beside the content on wide windows, a row above it when narrow. The parent is
// `flex flex-col gap-6 md:flex-row`.

export function FilterSidebar({ children }: { children: ReactNode }) {
  return (
    <aside aria-label="Filters" className="flex shrink-0 flex-row flex-wrap items-start gap-4 md:w-52 md:flex-col md:flex-nowrap md:items-stretch">
      {children}
    </aside>
  );
}

export function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-col gap-1.5">
      <p aria-hidden className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex flex-row flex-wrap gap-1 md:flex-col md:flex-nowrap">{children}</div>
    </div>
  );
}

export function FilterOption({ selected, count, onSelect, children }:
  { selected: boolean; count?: number; onSelect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex items-center justify-between gap-3 rounded-md border px-2.5 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60 md:border-transparent",
        selected && "border-primary bg-primary/10 text-primary md:border-transparent",
      )}
    >
      <span>{children}</span>
      {count !== undefined && <span className="text-xs text-muted-foreground tabular-nums">{count}</span>}
    </button>
  );
}
