import type { Library } from "@display-hub/core";
import { FilterGroup, FilterOption, FilterSidebar } from "@/components/FilterSidebar";
import type { PreviewPanel } from "@/components/panels";
import { widgetMeta, widgetTypes } from "@/components/widgetMeta";
import { Input } from "@/ui/input";
import { filterWidgets, type UsedFilter, type WidgetFilter } from "./filter";
import { PanelSelect } from "./PanelSelect";

const USED: [UsedFilter, string][] = [["all", "All"], ["used", "In use"], ["unused", "Unused"]];

/** Each count is what choosing that option would show, with the other filters as they are. */
export function DirectoryFilters({ library, filter, onChange, preview }: {
  library: Library;
  filter: WidgetFilter;
  onChange: (filter: WidgetFilter) => void;
  preview: { panels: PreviewPanel[]; current: PreviewPanel; select: (id: string) => void };
}) {
  const matches = (change: Partial<WidgetFilter>) => filterWidgets(library, { ...filter, ...change }).length;
  return (
    <FilterSidebar>
      <Input type="search" aria-label="Search widgets" placeholder="Search widgets" value={filter.query}
        onChange={(e) => onChange({ ...filter, query: e.target.value })} />
      <FilterGroup label="Category">
        {[null, ...widgetTypes].map((type) => (
          <FilterOption key={type ?? "all"} selected={filter.type === type} count={matches({ type })}
            onSelect={() => onChange({ ...filter, type })}>
            {type ? widgetMeta[type].label : "All"}
          </FilterOption>
        ))}
      </FilterGroup>
      <FilterGroup label="Preview on">
        <PanelSelect {...preview} className="w-full" />
      </FilterGroup>
      <FilterGroup label="Used">
        {USED.map(([used, label]) => (
          <FilterOption key={used} selected={filter.used === used} count={matches({ used })}
            onSelect={() => onChange({ ...filter, used })}>
            {label}
          </FilterOption>
        ))}
      </FilterGroup>
    </FilterSidebar>
  );
}
