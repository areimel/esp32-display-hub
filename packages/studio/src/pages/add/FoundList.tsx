import type { FoundDevice } from "@display-hub/core";
import { describePanel } from "@/components/panels";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";

/** An outline of the panel's shape, so displays can be told apart at a glance. */
function Shape({ panel }: { panel: FoundDevice["panel"] }) {
  const scale = 40 / Math.max(panel.w, panel.h);
  return (
    <span aria-hidden className="flex w-10 shrink-0 justify-center">
      <span
        className={cn("border-2 border-muted-foreground bg-black", panel.round ? "rounded-full" : "rounded-sm")}
        style={{ width: panel.w * scale, height: panel.h * scale }}
      />
    </span>
  );
}

export function FoundList({ found, onPair }:
  { found: FoundDevice[]; onPair: (target: { host: string; port: number; label: string }) => void }) {
  if (found.length === 0) {
    return (
      <p className="max-w-prose text-sm text-muted-foreground">
        No new displays yet. Power one on and keep it on the same Wi-Fi network as this app; it appears here by itself.
      </p>
    );
  }
  return (
    <ul className="divide-y border-y">
      {found.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
          <Shape panel={d.panel} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{d.model} <span className="font-normal text-muted-foreground">{d.name}</span></p>
            <p className="truncate text-sm text-muted-foreground">{describePanel(d.panel)}, at {d.host}</p>
          </div>
          {d.paired
            ? <p className="w-full pl-14 text-sm text-muted-foreground">Already paired with another app. To reset it, hold its buttons while it starts.</p>
            : (
              <Button aria-label={`Pair ${d.model} at ${d.host}`} onClick={() => onPair({ host: d.host, port: d.port, label: `Your ${d.model}` })}>
                Pair
              </Button>
            )}
        </li>
      ))}
    </ul>
  );
}
