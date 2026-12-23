import { Button } from "@/ui/button";
import { Hint, Problem } from "./fields.tsx";
import { close, findPorts, update, type Flow } from "./store.ts";

/** Which USB port the board is on, and what to do with it. Nothing is chosen for the user. */
export function PortStep({ flow }: { flow: Flow }) {
  const { ports, port, boards, loading, error } = flow;
  const noFirmware = boards !== null && boards.length === 0;
  return (
    <div className="flex flex-col gap-3">
      {loading && <p role="status" className="text-sm">Looking for USB ports…</p>}
      {!loading && ports.length > 0 && (
        <fieldset className="flex flex-col gap-1 rounded-md border bg-popover p-3">
          <legend className="sr-only">USB port</legend>
          {ports.map((p) => (
            <label key={p.name} className="flex items-start gap-2 py-1 text-sm break-all">
              <input type="radio" name="usb-port" className="mt-0.5 accent-primary" checked={port?.name === p.name} onChange={() => update({ port: p, installed: null })} />
              {p.label}
            </label>
          ))}
        </fieldset>
      )}
      {!loading && ports.length === 0 && !error && (
        <p role="status" className="text-sm">No USB ports found. Plug the board in with a data cable. Some cables only charge.</p>
      )}
      <Problem>{error}</Problem>
      <div className="flex flex-wrap gap-2">
        <Button disabled={loading || !port || !boards?.length} onClick={() => update({ stage: "install", error: null })}>Install Display Hub on it</Button>
        <Button variant="secondary" disabled={loading || !port} onClick={() => update({ stage: "wifi", error: null })}>Only set up WiFi</Button>
      </div>
      <Hint>Install on a new board. Only set up WiFi if it already runs Display Hub.</Hint>
      {noFirmware && <p role="status" className="text-sm">This copy of the app has no firmware to install. You can still set up WiFi.</p>}
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={loading} onClick={() => void findPorts()}>Refresh ports</Button>
        <Button variant="ghost" size="sm" disabled={loading} onClick={close}>Cancel</Button>
      </div>
    </div>
  );
}
