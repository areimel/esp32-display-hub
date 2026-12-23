import { useEffect, useState } from "react";
import { Button } from "@/ui/button";
import type { SerialChoice } from "../electron/ipc/channels.ts";

/** Electron has no port chooser, so main sends the list while a request is waiting. */
export function SerialPortPicker() {
  const [ports, setPorts] = useState<SerialChoice[] | null>(null);
  useEffect(() => window.displayHub.onSerialPorts(setPorts), []);
  // Leaving the panel must not leave the request open.
  useEffect(() => () => window.displayHub.chooseSerialPort(""), []);

  if (!ports) return null;
  return (
    <div role="group" aria-label="Serial ports" className="flex flex-col gap-2 rounded-md border bg-popover p-3">
      {ports.length === 0 && <p className="text-sm text-muted-foreground">No serial ports found. Plug the display in with a data cable.</p>}
      {ports.map((port) => (
        <Button key={port.portId} variant="secondary" className="justify-start" onClick={() => window.displayHub.chooseSerialPort(port.portId)}>
          {port.label}
        </Button>
      ))}
      <Button variant="ghost" className="self-start" onClick={() => window.displayHub.chooseSerialPort("")}>
        Cancel
      </Button>
    </div>
  );
}
