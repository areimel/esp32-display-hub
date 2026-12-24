import { useState, type FormEvent } from "react";
import { Button } from "@/ui/button";
import { NetworkFields, Option, Picker, PlainTextWarning, Problem } from "./fields.tsx";
import { join, toPorts, update, type Flow } from "./store.ts";
import { useNetworks } from "./useNetworks.ts";

/** A saved network, or one typed in now. */
export function WifiStep({ flow }: { flow: Flow }) {
  const { networks, error } = useNetworks();
  const [password, setPassword] = useState("");
  const saved = flow.saved !== null && networks?.names.includes(flow.saved) ? flow.saved : null;
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    setPassword("");
    void join(saved !== null ? { saved } : { ssid: flow.ssid, password, remember: flow.remember });
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <p className="text-sm break-all">Board on <strong>{flow.port?.label}</strong></p>
      {networks && networks.names.length > 0 && (
        <Picker id="wifi-network" label="Network" value={saved === null ? "other" : `saved:${saved}`}
          onChange={(value) => update({ saved: value === "other" ? null : value.slice("saved:".length) })}>
          <option value="other">Another network</option>
          {networks.names.map((name) => <option key={name} value={`saved:${name}`}>{name}</option>)}
        </Picker>
      )}
      {saved === null && (
        <>
          <NetworkFields id="wifi" ssid={flow.ssid} password={password} onSsid={(ssid) => update({ ssid })} onPassword={setPassword} />
          <Option id="wifi-remember" label="Remember this network" checked={flow.remember} onChange={(remember) => update({ remember })} />
          {networks && !networks.encrypted && <PlainTextWarning />}
        </>
      )}
      <Problem>{flow.error ?? error}</Problem>
      <div className="flex gap-2">
        <Button type="submit" disabled={saved === null && !flow.ssid}>Connect</Button>
        <Button type="button" variant="ghost" onClick={toPorts}>Back</Button>
      </div>
    </form>
  );
}
