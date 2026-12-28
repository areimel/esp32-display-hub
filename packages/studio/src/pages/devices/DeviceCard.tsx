import { useState } from "react";
import { shownScene, showLabel, type Device, type DeviceStatus } from "@display-hub/core";
import { Pencil, ScanEye, Trash2 } from "lucide-react";
import { useAction, useHub } from "@/app/hub";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { OverflowMenu } from "@/components/OverflowMenu";
import { ScenePreview } from "@/components/ScenePreview";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { DeviceControls } from "./DeviceControls";
import { statusLine } from "./format";
import { RenameDialog } from "./RenameDialog";

const dots = { online: "bg-online", connecting: "bg-primary animate-pulse motion-reduce:animate-none", offline: "bg-muted-foreground/50", rejected: "bg-destructive" };

/** A paired display: what it shows, and its controls underneath. */
export function DeviceCard({ device, status, onPairAgain }:
  { device: Device; status: DeviceStatus | undefined; onPairAgain: (device: Device) => void }) {
  const { api, state } = useHub();
  const run = useAction();
  const [dialog, setDialog] = useState<"rename" | "remove" | null>(null);
  const link = status?.link ?? "offline";
  const scene = shownScene(state.library, device, status);

  return (
    <article aria-label={device.name} className="flex min-w-0 flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex h-48 items-center justify-center rounded-md bg-muted p-3">
        <ScenePreview
          scene={scene}
          label={showLabel(state.library, device.show) ?? device.name}
          panel={device.panel}
          maxWidth={260}
          maxHeight={150}
          className={cn(link !== "online" && "opacity-40 saturate-50")}
        />
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate font-display text-2xl leading-tight font-semibold">{device.name}</h2>
          <OverflowMenu
            label={`More for ${device.name}`}
            items={[
              { label: "Identify", icon: ScanEye, disabled: link !== "online", onSelect: () => void run(() => api.identifyDevice(device.id), `${device.name} is showing its name`) },
              { label: "Rename", icon: Pencil, onSelect: () => setDialog("rename") },
              { label: "Remove", icon: Trash2, destructive: true, onSelect: () => setDialog("remove") },
            ]}
          />
        </div>
        <p className="flex items-baseline gap-2 text-sm text-muted-foreground">
          <span aria-hidden className={cn("size-2 shrink-0 rounded-full", dots[link])} />
          <span className="min-w-0">{statusLine(device, status)}</span>
        </p>
      </div>

      <div className="flex flex-col gap-3 border-t pt-3">
        {status?.error && <p role="alert" className="text-sm text-destructive">{status.error}</p>}
        {link === "rejected"
          ? <Button className="self-start" onClick={() => onPairAgain(device)} aria-label={`Pair again with ${device.name}`}>Pair again</Button>
          : <DeviceControls device={device} status={status} empty={!scene} />}
      </div>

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
