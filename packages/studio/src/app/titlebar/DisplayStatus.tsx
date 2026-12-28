import { useHubState } from "@/app/hub";
import { displayStatus } from "@/app/titlebar/status";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";

/** How many displays are reachable; opens Devices. Nothing until the hub has loaded. */
export function DisplayStatus({ onOpen }: { onOpen: () => void }) {
  const state = useHubState();
  if (!state) return null;
  const { text, online } = displayStatus(state.library.devices, state.status);
  return (
    <Button type="button" variant="ghost" size="sm" title={`${text}. Open Devices`} onClick={onOpen} className="min-w-8 text-muted-foreground motion-reduce:transition-none">
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", online ? "bg-online" : "bg-muted-foreground")} />
      {/* Phone widths show the dot alone; the words stay the button's name. */}
      <span className="sr-only sm:not-sr-only">{text}</span>
    </Button>
  );
}
