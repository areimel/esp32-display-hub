import { useEffect, useState } from "react";
import { isPlayable, type Device, type DeviceStatus, type Show } from "@display-hub/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAction, useHub } from "@/app/hub";
import { ShowingSelect } from "@/components/ShowingSelect";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/ui/button";
import { Label } from "@/ui/label";
import { Slider } from "@/ui/slider";
import { brightnessPercent, pagePosition } from "./format";

const caption = "text-xs font-semibold tracking-wide text-muted-foreground uppercase";

/** What one display shows, how to step or colour it, and its brightness. */
export function DeviceControls({ device, status, empty }:
  { device: Device; status: DeviceStatus | undefined; empty: boolean }) {
  const { api, state } = useHub();
  const run = useAction();
  const [brightness, setBrightness] = useState(device.brightness);
  useEffect(() => setBrightness(device.brightness), [device.brightness]);

  const { show } = device;
  const online = status?.link === "online";
  const showingLabel = status && status.link !== "offline" ? "Showing" : "Showing when it returns";
  const playlist = show?.kind === "playlist" ? state.library.playlists.find((p) => p.id === show.id) : undefined;
  const position = playlist && pagePosition(playlist, status);
  const canStep = (playlist?.pages.filter(isPlayable).length ?? 0) > 1;
  const setShow = (next: Show) => void run(() => api.updateDevice(device.id, { show: next }));
  const step = (by: 1 | -1) => void run(() => api.stepDevice(device.id, by));
  const selectId = `showing-${device.id}`;
  const sliderLabel = `Brightness of ${device.name}`;

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={selectId} className={caption}>{showingLabel}</Label>
        <div className="flex flex-wrap items-center gap-1.5">
          <ShowingSelect id={selectId} value={show} label={`${showingLabel} on ${device.name}`} className="min-w-32 flex-1" onChange={setShow} />
          {playlist && online && (
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="icon" disabled={!canStep} onClick={() => step(-1)} aria-label={`Previous page on ${device.name}`}>
                <ChevronLeft />
              </Button>
              {position && <span className="text-sm text-muted-foreground tabular-nums">{position}</span>}
              <Button variant="outline" size="icon" disabled={!canStep} onClick={() => step(1)} aria-label={`Next page on ${device.name}`}>
                <ChevronRight />
              </Button>
            </div>
          )}
          {show?.kind === "widget" && (
            <ThemeToggle value={show.theme} label={`Colours on ${device.name}`} onChange={(theme) => setShow({ ...show, theme })} />
          )}
        </div>
        {empty && show && <p className="text-sm text-muted-foreground">There is nothing to show yet.</p>}
      </div>
      {/* A two-colour e-ink panel has no backlight to dim. */}
      {device.panel.mono ? (
        <p className="text-sm text-muted-foreground">E-ink, no backlight</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <span aria-hidden className={caption}>Brightness</span>
          <div className="flex h-6 items-center gap-3">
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
        </div>
      )}
    </>
  );
}
