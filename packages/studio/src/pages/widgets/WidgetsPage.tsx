import { useHub } from "@/app/hub";
import { Directory } from "./Directory";
import { useWidgetSession } from "./session";
import { WidgetEditor } from "./WidgetEditor";
import { WidgetView } from "./WidgetView";

/** The directory, or the widget that is open. */
export function WidgetsPage() {
  const { state } = useHub();
  const session = useWidgetSession();
  if (!session) return <Directory />;

  const { draft, isNew, mode, dirty, returnTo } = session;
  const saved = state.library.widgets.find((w) => w.id === draft.id);
  // Deleted elsewhere with nothing to lose.
  if (!saved && !isNew && !dirty) return <Directory />;
  // Without changes of its own the page follows the library, which `dhub` may edit too.
  const current = isNew || dirty ? draft : saved!;

  return mode === "view" && saved
    ? <WidgetView key={draft.id} saved={saved} />
    : <WidgetEditor key={draft.id} draft={current} saved={saved} isNew={isNew} dirty={dirty} returnTo={returnTo} />;
}
