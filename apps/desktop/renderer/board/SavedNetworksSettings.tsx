import { useState, type FormEvent } from "react";
import { messageOf } from "@/app/hub";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { SettingsRow } from "@/pages/settings/SettingsRow";
import { Button } from "@/ui/button";
import { boardSetup } from "./client.ts";
import { NetworkFields, PlainTextWarning, Problem } from "./fields.tsx";
import { useNetworks } from "./useNetworks.ts";

/** The WiFi networks kept for setting up boards. Names are shown; passwords only ever go in. */
export function SavedNetworksSettings() {
  const { networks, error, reload } = useNetworks();
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const change = async (work: () => Promise<void>): Promise<boolean> => {
    setProblem(null);
    try {
      await work();
      await reload();
      return true;
    } catch (cause) {
      setProblem(messageOf(cause));
      return false;
    }
  };
  const add = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setPassword("");
    if (await change(() => boardSetup.saveNetwork(ssid, password))) setSsid("");
  };

  return (
    <SettingsRow title="Saved networks" hint="Put a board on WiFi without typing the password again.">
      {networks && networks.names.length === 0 && <p className="text-sm text-muted-foreground">No saved networks.</p>}
      {networks && networks.names.length > 0 && (
        <ul aria-label="Saved networks" className="w-full max-w-md divide-y rounded-md border bg-popover">
          {networks.names.map((name) => (
            <li key={name} className="flex items-center justify-between gap-3 py-1.5 pr-1.5 pl-3 text-sm">
              <span className="min-w-0 break-all">{name}</span>
              <ConfirmDialog
                trigger={<Button variant="ghost" size="sm" aria-label={`Forget ${name}`}>Forget</Button>}
                title={`Forget ${name}?`}
                description="Its password is removed from this computer. Boards already on the network stay on it."
                confirmLabel="Forget"
                onConfirm={() => void change(() => boardSetup.forgetNetwork(name))}
              />
            </li>
          ))}
        </ul>
      )}
      <form aria-label="Add a network" className="flex w-full max-w-md flex-col gap-3" onSubmit={(e) => void add(e)}>
        <NetworkFields id="saved" ssid={ssid} password={password} onSsid={setSsid} onPassword={setPassword} />
        {networks && !networks.encrypted && <PlainTextWarning />}
        <Button type="submit" variant="outline" className="self-start" disabled={!ssid}>Save network</Button>
      </form>
      <Problem>{problem ?? error}</Problem>
    </SettingsRow>
  );
}
