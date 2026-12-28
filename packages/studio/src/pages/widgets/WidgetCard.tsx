import { widgetScene, widgetUses, type Panel, type SavedWidget } from "@display-hub/core";
import { useHub } from "@/app/hub";
import { OverflowMenu, type OverflowItem } from "@/components/OverflowMenu";
import { ScenePreview } from "@/components/ScenePreview";
import { openWidget } from "./session";
import { usedLine } from "./uses";

export function WidgetCard({ saved, panel, items }: { saved: SavedWidget; panel: Panel; items: readonly OverflowItem[] }) {
  const { state } = useHub();
  const used = usedLine(widgetUses(state.library, saved.id));
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-lg border bg-card p-3">
      <button
        type="button"
        aria-label={`Open ${saved.name}`}
        onClick={() => openWidget(saved)}
        className="flex h-44 items-center justify-center rounded-md bg-stage p-3 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <span className="pointer-events-none w-full">
          <ScenePreview scene={widgetScene(saved.widget, "dark")} label={saved.name} panel={panel} maxHeight={132} maxWidth={240} />
        </span>
      </button>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium">{saved.name}</h3>
          <p className="truncate text-sm text-muted-foreground" title={used}>{used}</p>
        </div>
        <OverflowMenu label={`More for ${saved.name}`} items={items} />
      </div>
    </li>
  );
}
