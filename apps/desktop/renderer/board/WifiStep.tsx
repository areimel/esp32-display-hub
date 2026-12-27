import { useState, type FormEvent } from "react";
import { Button } from "@/ui/button";
import { Problem } from "./fields.tsx";
import { forgetPassword, NetworkChoiceFields, networkOf, newNetworkForm, type NetworkForm } from "./NetworkChoiceFields.tsx";
import { join, toPorts, type Flow } from "./store.ts";
import { useNetworks } from "./useNetworks.ts";

/** A saved network, or one typed in now. Also the way to try WiFi again after an install that did not join. */
export function WifiStep({ flow }: { flow: Flow }) {
  const { networks, error } = useNetworks();
  // After an install that did not join, the network it tried is kept as the name; the password is typed again.
  const tried = flow.installed?.wifi?.network;
  const [form, setForm] = useState<NetworkForm>(() => (tried ? { ...newNetworkForm(), mode: "other", ssid: tried } : newNetworkForm()));
  const choice = networkOf(form, networks?.names ?? []);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!choice?.network) return;
    setForm(forgetPassword);
    void join(choice.network);
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <p className="text-sm break-all">Board on <strong>{flow.port?.label}</strong></p>
      <NetworkChoiceFields id="wifi" networks={networks} form={form} onChange={setForm} />
      <Problem>{flow.error ?? error}</Problem>
      <div className="flex gap-2">
        <Button type="submit" disabled={choice === null}>Connect</Button>
        <Button type="button" variant="ghost" onClick={toPorts}>Back</Button>
      </div>
    </form>
  );
}
