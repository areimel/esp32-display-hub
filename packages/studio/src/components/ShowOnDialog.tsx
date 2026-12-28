import { showLabel, type Device, type Show } from "@display-hub/core";
import { navigate } from "@/app/nav";
import { useAction, useHub } from "@/app/hub";
import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/ui/dialog";

interface Target { kind: "playlist" | "widget"; id: string }

/** Puts a playlist or a widget on paired displays, saying what each one stops showing. */
export function ShowOnDialog({ open, onOpenChange, target }:
  { open: boolean; onOpenChange: (open: boolean) => void; target: Target }) {
  const { api, state } = useHub();
  const run = useAction();
  const { library } = state;
  const name = showLabel(library, { ...target, theme: "dark" }) ?? `this ${target.kind}`;

  const show = (device: Device) => {
    const theme = device.show?.kind === "widget" ? device.show.theme : "dark";
    const next: Show = target.kind === "widget" ? { kind: "widget", id: target.id, theme } : { kind: "playlist", id: target.id };
    void run(() => api.updateDevice(device.id, { show: next }), `${device.name} now shows ${name}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="leading-tight break-words">Show {name} on a display</DialogTitle>
          <DialogDescription>
            {library.devices.length ? "A display shows one thing at a time." : "No display is paired yet."}
          </DialogDescription>
        </DialogHeader>
        {library.devices.length > 0 && (
          <ul className="divide-y">
            {library.devices.map((device) => {
              const current = showLabel(library, device.show);
              const already = device.show?.kind === target.kind && device.show.id === target.id;
              const action = already ? "Showing" : current ? `Replace ${current}` : "Show here";
              return (
                <li key={device.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{device.name}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {already ? "Already showing this" : `Showing ${current ?? "nothing"}`}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={already}
                    onClick={() => show(device)}
                    aria-label={`${action} on ${device.name}`}
                    className="h-auto min-h-8 max-w-full py-1 whitespace-normal"
                  >
                    {action}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        <DialogFooter>
          {library.devices.length === 0 && (
            <Button onClick={() => { onOpenChange(false); navigate("add"); }}>Add a display</Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
