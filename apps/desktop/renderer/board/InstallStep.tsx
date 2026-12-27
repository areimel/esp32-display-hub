import { useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/ui/button";
import type { NetworkChoice } from "../../electron/setup/types.ts";
import { Hint, Option, Picker, Problem } from "./fields.tsx";
import { forgetPassword, NetworkChoiceFields, networkOf, newNetworkForm, type NetworkForm } from "./NetworkChoiceFields.tsx";
import { install, toPorts, update, type Flow } from "./store.ts";
import { useNetworks } from "./useNetworks.ts";

/** The network the install is about to write, as the confirm dialog says it. */
const onNetwork = (network: NetworkChoice | null, erase: boolean): string => {
  if (network === null) return erase ? "No WiFi network is written." : "Its WiFi is left as it is.";
  if ("saved" in network) return `It joins the saved network "${network.saved}".`;
  return `It joins the network "${network.ssid}".${network.remember ? " The network is saved on this computer." : ""}`;
};

export function InstallStep({ flow }: { flow: Flow }) {
  const { networks, error } = useNetworks();
  const [form, setForm] = useState<NetworkForm>(newNetworkForm);
  // The choice waits here until the dialog is answered; its password is kept only for that.
  const [asking, setAsking] = useState<{ network: NetworkChoice | null } | null>(null);
  const board = flow.boards?.find((b) => b.id === flow.board);
  const choice = networkOf(form, networks?.names ?? []);
  const ask = (event: FormEvent): void => {
    event.preventDefault();
    if (!choice) return;
    setAsking(choice);
    setForm(forgetPassword);
  };
  const confirm = (): void => {
    if (!asking) return;
    const { network } = asking;
    setAsking(null);
    void install(network);
  };
  return (
    <form className="flex flex-col gap-4" onSubmit={ask}>
      <p className="text-sm break-all">Board on <strong>{flow.port?.label}</strong></p>
      <div className="flex flex-col gap-1.5">
        <Picker id="board" label="Board" value={flow.board} onChange={(id) => update({ board: id })}>
          <option value="">Choose a board</option>
          {flow.boards?.map((b) => <option key={b.id} value={b.id}>{b.label} ({b.chip})</option>)}
        </Picker>
        <Hint>Pick yours by name. Similar boards share a chip, so the app cannot tell them apart.</Hint>
      </div>
      <NetworkChoiceFields id="install" networks={networks} allowNone form={form} onChange={setForm} />
      <Option id="backup" label="Save a backup first" checked={flow.backup} onChange={(backup) => update({ backup })}
        hint="Installing replaces what is on the board. A backup can take several minutes." />
      <Option id="erase" label="Erase everything first" checked={flow.erase} onChange={(erase) => update({ erase })}
        hint="WiFi and pairing saved on the board are lost." />
      <Problem>{flow.error ?? error}</Problem>
      <div className="flex gap-2">
        <Button type="submit" disabled={!board || choice === null}>Install</Button>
        <Button type="button" variant="ghost" onClick={toPorts}>Back</Button>
      </div>
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        title={`Install on ${board?.label}?`}
        description={<>
          Display Hub for {board?.label} (version {board?.version}) will be written to the board on {flow.port?.label}.
          {flow.backup ? " A backup is saved first." : " No backup is saved."}
          {flow.erase && " Everything on the board is erased, including saved WiFi and pairing."}
          {" "}{onNetwork(asking?.network ?? null, flow.erase)}
        </>}
        confirmLabel="Install on this board"
        onConfirm={confirm}
      />
    </form>
  );
}
