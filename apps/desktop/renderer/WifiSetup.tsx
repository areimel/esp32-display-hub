import { useState, type FormEvent } from "react";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { SerialPortPicker } from "./SerialPortPicker.tsx";
import { useImprov, type DeviceInfo } from "./useImprov.ts";

function NetworkForm({ info, busy, error, onJoin, onCancel }: {
  info: DeviceInfo; busy: boolean; error: string | undefined;
  onJoin(ssid: string, password: string): void; onCancel(): void;
}) {
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    onJoin(ssid, password);
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <p className="text-sm">
        Connected to <strong>{info.name}</strong>
        <span className="text-muted-foreground"> · {info.firmware} {info.version} · {info.chip}</span>
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="wifi-ssid">Network name</Label>
        <Input id="wifi-ssid" value={ssid} onChange={(e) => setSsid(e.target.value)} required maxLength={32} autoComplete="off" spellCheck={false} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="wifi-password">Password</Label>
        <Input id="wifi-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={64} autoComplete="off" />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !ssid}>{busy ? "Connecting…" : "Connect"}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

/** Puts a new display on the WiFi network over its USB cable (Improv Serial). */
export function WifiSetup() {
  const { phase, connect, join, cancel } = useImprov();
  return (
    <section aria-label="WiFi setup over USB" className="flex max-w-md flex-col gap-3">
      <p className="text-sm text-muted-foreground">Plug it into this computer by USB to put it on your WiFi network.</p>
      {phase.step === "idle" && (
        <>
          {phase.error && <p role="alert" className="text-sm text-destructive">{phase.error}</p>}
          <Button className="self-start" onClick={() => void connect()}>Choose USB port</Button>
        </>
      )}
      {phase.step === "opening" && <p role="status" className="text-sm">Looking for the display…</p>}
      {(phase.step === "ready" || phase.step === "joining") && (
        <NetworkForm
          info={phase.info} busy={phase.step === "joining"} error={phase.error}
          onJoin={(ssid, password) => void join(phase.info, ssid, password)} onCancel={() => void cancel()}
        />
      )}
      {phase.step === "done" && (
        <>
          <p role="status" className="text-sm">
            <strong>{phase.info.name}</strong> is on the network{phase.url ? ` (${phase.url})` : ""}. It appears under found displays shortly.
          </p>
          <Button variant="secondary" className="self-start" onClick={() => void cancel()}>Set up another</Button>
        </>
      )}
      <SerialPortPicker />
    </section>
  );
}
