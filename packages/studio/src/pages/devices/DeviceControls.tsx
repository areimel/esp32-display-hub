import { useEffect, useState } from "react";
import type { Device, DeviceStatus } from "@display-hub/core";
import { ChevronLeft, ChevronRight, Sun } from "lucide-react";
import { useAction, useHub } from "@/app/hub";
import { PlaylistSelect } from "@/components/PlaylistSelect";
import { Button } from "@/ui/button";
import { Slider } from "@/ui/slider";
import { brightnessPercent } from "./format";

/** Playlist, previous and next, and brightness for one display. */
export function DeviceControls({ device, status }: { device: Device; status: DeviceStatus | undefined }) {
  const { api, state } = useHub();
  const run = useAction();
  const [brightness, setBrightness] = useState(device.brightness);
  useEffect(() => setBrightness(device.brightness), [device.brightness]);

  const playlist = state.library.playlists.find((p) => p.id === device.playlistId);
  const canStep = status?.link === "online" && (playlist?.items.length ?? 0) > 1;
  const step = (by: 1 | -1) => void run(() => api.stepDevice(device.id, by));
  const sliderLabel = `Brightness of ${device.name}`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1.5">
        <PlaylistSelect
          value={device.playlistId}
          label={`Playlist for ${device.name}`}
          className="min-w-0 flex-1"
          onChange={(playlistId) => void run(() => api.updateDevice(device.id, { playlistId }))}
        />
        <Button variant="outline" size="icon" disabled={!canStep} onClick={() => step(-1)} aria-label={`Previous screen on ${device.name}`}>
          <ChevronLeft />
        </Button>
        <Button variant="outline" size="icon" disabled={!canStep} onClick={() => step(1)} aria-label={`Next screen on ${device.name}`}>
          <ChevronRight />
        </Button>
      </div>
      {/* A two-colour e-ink panel has no backlight to dim. */}
      {device.panel.mono ? (
        <p className="flex h-6 items-center text-sm text-muted-foreground">E-ink, no backlight</p>
      ) : (
        <div className="flex h-6 items-center gap-3">
          <Sun aria-hidden className="size-4 text-muted-foreground" />
          <Slider
            // The thumb is what gets focus, and the shared slider cannot name it.
            ref={(root) => { root?.querySelector("[role=slider]")?.setAttribute("aria-label", sliderLabel); }}
            min={1}
            max={255}
            value={[brightness]}
            onValueChange={([value]) => setBrightness(value ?? brightness)}
            onValueCommit={([value]) => void run(() => api.updateDevice(device.id, { brightness: value }))}
          />
          <span className="w-10 text-right font-display text-lg leading-none tabular-nums">{brightnessPercent(brightness)}%</span>
        </div>
      )}
    </div>
  );
}
