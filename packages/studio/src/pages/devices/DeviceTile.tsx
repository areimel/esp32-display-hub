import { useState } from "react";
import type { Device, DeviceStatus } from "@display-hub/core";
import { Ellipsis, Pencil, ScanEye, Trash2 } from "lucide-react";
import { useAction, useHub } from "@/app/hub";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { describePanel } from "@/components/panels";
import { ScreenPreview } from "@/components/ScreenPreview";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/ui/dropdown-menu";
import { DeviceControls } from "./DeviceControls";
import { healthWords, linkWords, shownScreen } from "./format";
import { RenameDialog } from "./RenameDialog";

const dots = { online: "bg-[#6fbf73]", connecting: "bg-primary animate-pulse motion-reduce:animate-none", offline: "bg-muted-foreground/50", rejected: "bg-destructive" };

/** A paired display: what it shows, standing on a shelf, with its controls underneath. */
export function DeviceTile({ device, status, onPairAgain }:
  { device: Device; status: DeviceStatus | undefined; onPairAgain: (device: Device) => void }) {
  const { api, state } = useHub();
  const run = useAction();
  const [dialog, setDialog] = useState<"rename" | "remove" | null>(null);
  const link = status?.link ?? "offline";
  const screen = shownScreen(state.library, device, status);
  const health = healthWords(status);

  return (
    <article aria-label={device.name} className="flex min-w-0 flex-col gap-4">
      <div className="flex h-64 items-end justify-center border-b-2 border-input px-2 pb-3">
        <ScreenPreview
          screen={screen}
          panel={device.panel}
          maxWidth={300}
          maxHeight={224}
          className={cn(link !== "online" && "opacity-40 saturate-50")}
        />
      </div>

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-display text-2xl leading-tight font-semibold">{device.name}</h3>
          <p className="flex items-center gap-2 text-sm">
            <span aria-hidden className={cn("size-2 shrink-0 rounded-full", dots[link])} />
            <span className="truncate">
              {linkWords[link]}
              {screen && link === "online" && <span className="text-muted-foreground">, showing {screen.name}</span>}
              {!screen && <span className="text-muted-foreground">, nothing to show</span>}
            </span>
          </p>
          <p className="truncate text-sm text-muted-foreground">{device.model}, {describePanel(device.panel)}</p>
          <p className="min-h-5 truncate text-sm text-muted-foreground">{health}</p>
        </div>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`More actions for ${device.name}`}><Ellipsis /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={link !== "online"} onSelect={() => void run(() => api.identifyDevice(device.id), `${device.name} is showing its name`)}>
              <ScanEye /> Identify
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDialog("rename")}><Pencil /> Rename</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog("remove")}><Trash2 /> Remove</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {status?.error && <p role="alert" className="text-sm text-destructive">{status.error}</p>}
      {link === "rejected"
        ? <Button onClick={() => onPairAgain(device)}>Pair again</Button>
        : <DeviceControls device={device} status={status} />}

      {dialog === "rename" && <RenameDialog device={device} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={dialog === "remove"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={`Remove ${device.name}?`}
        description={link === "online"
          ? "It stops playing and forgets this app. You can pair it again later."
          : "This display is not connected, so it cannot be told. To pair it again later, hold its buttons while it starts."}
        confirmLabel="Remove display"
        onConfirm={() => void run(() => api.removeDevice(device.id), `Removed ${device.name}`)}
      />
    </article>
  );
}
