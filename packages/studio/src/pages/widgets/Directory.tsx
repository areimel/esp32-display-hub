import { useState } from "react";
import { LayoutGrid, Plus } from "lucide-react";
import { useHub } from "@/app/hub";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { widgetMeta } from "@/components/widgetMeta";
import { Button } from "@/ui/button";
import { DirectoryFilters } from "./DirectoryFilters";
import { filterWidgets, groupByType, noFilter, type WidgetFilter } from "./filter";
import { NewWidgetDialog } from "./NewWidgetDialog";
import { usePreviewPanel } from "./PanelSelect";
import { useWidgetActions } from "./useWidgetActions";
import { WidgetCard } from "./WidgetCard";

/** Kept while the app runs, so coming back from a widget finds the list as it was. */
let lastFilter = noFilter;

export function Directory() {
  const { state } = useHub();
  const { library } = state;
  const preview = usePreviewPanel();
  const actions = useWidgetActions();
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState(lastFilter);
  const change = (next: WidgetFilter) => {
    lastFilter = next;
    setFilter(next);
  };
  const groups = groupByType(filterWidgets(library, filter));
  const newButton = <Button onClick={() => setCreating(true)}><Plus aria-hidden />New widget</Button>;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader title="Widgets" description="The things your displays can show." actions={newButton} />
      {library.widgets.length === 0 ? (
        <EmptyState icon={<LayoutGrid />} title="No widgets yet" action={newButton}>
          Make a clock, the weather or your own words, then show it on a display.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-6 md:flex-row">
          <DirectoryFilters library={library} filter={filter} onChange={change} preview={preview} />
          <div className="min-w-0 flex-1 space-y-8">
            {groups.length === 0 && (
              <EmptyState title="No widget matches" action={<Button variant="outline" onClick={() => change(noFilter)}>Clear filters</Button>} />
            )}
            {groups.map(({ type, widgets }) => (
              <section key={type} aria-label={widgetMeta[type].plural} className="space-y-3">
                <h2 className="font-display text-xl font-semibold">
                  {widgetMeta[type].plural} <span className="text-base text-muted-foreground tabular-nums">{widgets.length}</span>
                </h2>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))] gap-4">
                  {widgets.map((saved) => (
                    <WidgetCard key={saved.id} saved={saved} panel={preview.current.panel} items={actions.cardItems(saved)} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}
      <NewWidgetDialog open={creating} onOpenChange={setCreating} />
      {actions.dialogs}
    </div>
  );
}
