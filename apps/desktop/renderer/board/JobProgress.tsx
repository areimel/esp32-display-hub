import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/ui/button";
import type { Progress } from "../../electron/setup/types.ts";
import { stop, type Flow } from "./store.ts";

const STEPS: Record<Progress["step"], string> = {
  connecting: "Connecting to the board",
  backup: "Saving a backup",
  erasing: "Erasing the board",
  writing: "Installing Display Hub",
  restarting: "Restarting the board",
  wifi: "Joining the network",
};

/** What the board job is doing, whoever started it. */
export function JobProgress({ flow }: { flow: Flow }) {
  const [asking, setAsking] = useState(false);
  const { progress, job, stopping } = flow;
  const writing = progress?.step === "erasing" || progress?.step === "writing";
  const words = stopping ? "Stopping" : progress ? STEPS[progress.step] : "Working";
  const percent = progress && progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : null;
  return (
    <div className="flex flex-col gap-3">
      {job === null && <p className="text-sm">Another board job is running, for example from the command line. Wait for it to finish.</p>}
      <p role="status" className="text-sm font-medium">{words}…</p>
      {percent !== null && (
        <div className="flex items-center gap-3">
          <div role="progressbar" aria-label={words} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-2 flex-1 overflow-hidden rounded-full bg-input">
            <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
          </div>
          <span aria-hidden className="w-10 text-right text-sm text-muted-foreground tabular-nums">{percent}%</span>
        </div>
      )}
      {writing && <p className="text-sm font-medium text-destructive">Do not unplug the board.</p>}
      <Button variant="outline" className="self-start" disabled={stopping} onClick={() => (writing ? setAsking(true) : void stop())}>Stop</Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Stop while writing?"
        description="The board will not work until Display Hub is installed on it again."
        confirmLabel="Stop anyway"
        onConfirm={() => void stop()}
      />
    </div>
  );
}
