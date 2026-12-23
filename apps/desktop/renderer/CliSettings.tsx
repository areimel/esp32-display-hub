import { useEffect, useState } from "react";
import { useAction } from "@/app/hub";
import { Choice } from "@/pages/settings/Choice";
import { SettingsRow } from "@/pages/settings/SettingsRow";
import { Label } from "@/ui/label";
import { Switch } from "@/ui/switch";
import type { CliView, Reply } from "../electron/ipc/channels.ts";
import { CopyLine } from "./CopyLine.tsx";

async function unwrap<T>(reply: Promise<Reply>): Promise<T> {
  const answer = await reply;
  if (!answer.ok) throw new Error(answer.message);
  return answer.value as T;
}

function Status({ view }: { view: CliView }) {
  if (view.error) return <p role="alert" className="text-sm text-destructive">{view.error}</p>;
  return <p role="status" className="text-sm">{view.running ? "Ready" : "Off"}</p>;
}

/** Turns `dhub` on and off, and says how to connect it. Off until the user turns it on. */
export function CliSettings() {
  const run = useAction();
  const [view, setView] = useState<CliView | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void run(async () => setView(await unwrap<CliView>(window.displayHub.cli.status())));
  }, [run]);

  const save = async (patch: Partial<Pick<CliView, "enabled" | "access">>): Promise<void> => {
    if (!view) return;
    const { enabled, access } = { ...view, ...patch };
    setBusy(true);
    await run(async () => setView(await unwrap<CliView>(window.displayHub.cli.configure({ enabled, access }))));
    setBusy(false);
  };
  const copy = (command: keyof CliView["commands"]) =>
    void run(() => unwrap(window.displayHub.cli.copy(command)), "Copied");

  return (
    <SettingsRow title="Command line" hint="Lets the dhub command and AI agents use this app.">
      {view && (
        <>
          <div className="flex items-center gap-2">
            <Switch id="cli-enabled" checked={view.enabled} disabled={busy} onCheckedChange={(enabled) => void save({ enabled })} />
            <Label htmlFor="cli-enabled">Command line</Label>
          </div>
          <Choice label="Command line access" value={view.access} disabled={busy} options={[["full", "Full control"], ["read", "Read only"]]}
            onChange={(access) => void save({ access: access as CliView["access"] })} />
          <Status view={view} />
          {view.enabled && (
            <>
              <p className="text-sm text-muted-foreground">While this is on, anything running as you on this computer can use it.</p>
              <CopyLine title="Connect this computer" text={view.commands.setup} onCopy={() => copy("setup")}
                hint="Run this in a terminal. It adds dhub to ~/.local/bin and installs a Claude Code skill." />
              <CopyLine title="Tell any other AI agent" text={view.commands.agent} onCopy={() => copy("agent")}
                hint="Paste this into its chat." />
            </>
          )}
        </>
      )}
    </SettingsRow>
  );
}
