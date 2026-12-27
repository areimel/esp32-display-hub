import { Button } from "@/ui/button";
import { InstallStep } from "./InstallStep.tsx";
import { JobProgress } from "./JobProgress.tsx";
import { PortStep } from "./PortStep.tsx";
import { close, findPorts, useFlow, type Flow } from "./store.ts";
import { WifiStep } from "./WifiStep.tsx";

const Installed = ({ installed }: { installed: NonNullable<Flow["installed"]> }) => (
  <div role="status" className="flex flex-col gap-1 text-sm">
    <p>Installed Display Hub {installed.version} on <strong>{installed.board}</strong>.</p>
    {installed.backup && <p>Backup saved to <code className="break-all select-all">{installed.backup}</code></p>}
  </div>
);

const Actions = () => (
  <div className="flex gap-2">
    <Button variant="secondary" onClick={() => void findPorts()}>Set up another</Button>
    <Button variant="ghost" onClick={close}>Done</Button>
  </div>
);

function Step({ flow }: { flow: Flow }) {
  if (flow.job || flow.progress) return <JobProgress flow={flow} />;
  if (flow.stage === "port") return <PortStep flow={flow} />;
  if (flow.stage === "install") return <InstallStep flow={flow} />;
  if (flow.stage === "wifi") {
    return (
      <>
        {flow.installed && <Installed installed={flow.installed} />}
        <WifiStep flow={flow} />
      </>
    );
  }
  if (flow.stage === "done" && flow.installed) {
    return (
      <>
        <Installed installed={flow.installed} />
        <Actions />
      </>
    );
  }
  if (flow.stage === "joined" && flow.joined) {
    const { board, network, url } = flow.joined;
    return (
      <>
        {flow.installed && <Installed installed={flow.installed} />}
        <p role="status" className="text-sm">
          <strong>{board}</strong> is on <strong>{network}</strong>{url ? ` (${url})` : ""}. It appears under found displays shortly.
        </p>
        <Actions />
      </>
    );
  }
  return <Button className="self-start" onClick={() => void findPorts()}>Choose USB port</Button>;
}

/** Puts Display Hub and WiFi on a board over its USB cable. */
export function BoardFlow() {
  const flow = useFlow();
  return (
    <section aria-label="Board setup over USB" className="flex max-w-md flex-col gap-3">
      <p className="text-sm text-muted-foreground">Plug it into this computer by USB to install Display Hub and put it on your WiFi network.</p>
      <Step flow={flow} />
    </section>
  );
}
