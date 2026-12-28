import { CLOCK_FACES, shownScene, widgetUses, type HubState, type SavedWidget, type Widget } from "@display-hub/core";
import { MonitorSmartphone, Pencil } from "lucide-react";
import { useHub } from "@/app/hub";
import { OverflowMenu } from "@/components/OverflowMenu";
import { Button } from "@/ui/button";
import { PreviewStage } from "./PreviewStage";
import { setWidgetSession } from "./session";
import { useWidgetActions } from "./useWidgetActions";
import { listNames, usedSentences } from "./uses";
import { WidgetHeading } from "./WidgetHeading";

/** One sentence on how a clock is set up; other categories show all there is to see. */
const summary = (widget: Widget): string =>
  widget.type === "clock" ? `${CLOCK_FACES[widget.face].label} face, ${widget.showDate ? "with" : "without"} the date. ` : "";

/** The online displays that have this widget in their picture at the moment. */
const showingNow = ({ library, status }: HubState, saved: SavedWidget): string[] =>
  library.devices
    .filter((device) => status[device.id]?.link === "online"
      && shownScene(library, device, status[device.id])?.cells.some((cell) => cell?.widget === saved.widget))
    .map((device) => device.name);

/** The widget page as it opens: a preview, with nothing to change until asked. */
export function WidgetView({ saved }: { saved: SavedWidget }) {
  const { state } = useHub();
  const actions = useWidgetActions();
  const now = showingNow(state, saved);

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <WidgetHeading
        type={saved.widget.type}
        onBack={() => setWidgetSession(null)}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => actions.showOn(saved)}><MonitorSmartphone aria-hidden />Show on...</Button>
            <Button size="sm" onClick={() => setWidgetSession({ draft: saved, isNew: false, mode: "edit", dirty: false })}>
              <Pencil aria-hidden />Edit widget
            </Button>
            <OverflowMenu label={`More for ${saved.name}`} items={actions.items(saved)} />
          </>
        }
      >
        <h1 className="font-display text-3xl leading-tight font-semibold break-words">{saved.name}</h1>
      </WidgetHeading>
      <PreviewStage saved={saved} />
      <p className="text-center text-sm text-muted-foreground">
        {summary(saved.widget)}
        {usedSentences(widgetUses(state.library, saved.id))}
        {now.length > 0 && ` Showing on ${listNames(now)} now.`}
      </p>
      {actions.dialogs}
    </div>
  );
}
