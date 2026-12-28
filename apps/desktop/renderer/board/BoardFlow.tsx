import { useState } from "react";
import type { PairHelp } from "@/app/App";
import { SetupSteps } from "@/pages/add/SetupSteps";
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

/** Which of the four numbered steps the flow is on. */
function stepNumber({ stage, job, progress }: Flow): 1 | 2 | 3 | 4 {
  // A job, ours or one from `dhub`, says more than the form it was started from.
  if (job === "wifi" || progress?.step === "wifi") return 3;
  if (job || progress) return 2;
  return { idle: 1, port: 1, install: 2, wifi: 3, done: 3, joined: 4 }[stage] as 1 | 2 | 3 | 4;
}

/**
 * The found displays that can be the board that just joined. Display Hub reports no address over
 * USB, so after an install the board's name is matched against the found models; after WiFi alone
 * there is nothing to match, and only a lone new display is offered.
 */
function joinedMatches(found: PairHelp["found"], flow: Flow): PairHelp["found"] {
  const fresh = found.filter((device) => !device.paired);
  const url = flow.joined?.url;
  if (url && URL.canParse(url)) return fresh.filter((device) => device.host === new URL(url).hostname);
  if (flow.installed) return fresh.filter((device) => device.model === flow.installed?.board);
  return fresh.length === 1 ? fresh : [];
}

/** The display last sent to pairing, and for which join. Kept while another page is visited. */
let lastSent: { joined: Flow["joined"]; id: string } | null = null;

function PairNow({ flow, help }: { flow: Flow; help: PairHelp }) {
  const [sent, setSent] = useState(lastSent);
  if (sent && sent.joined === flow.joined && help.paired.some((device) => device.id === sent.id)) {
    return (
      <div className="flex items-center justify-between gap-3 text-sm">
        <p role="status">Paired</p>
        <Button size="sm" onClick={help.showDevices}>Go to Devices</Button>
      </div>
    );
  }
  const matches = joinedMatches(help.found, flow);
  if (!matches.length) return <p className="text-sm">It will appear in the list on this page shortly.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {matches.map(({ id, model, host, port }) => (
        <li key={id} className="flex items-center justify-between gap-3 text-sm">
          <span>{model} at {host}</span>
          <Button size="sm" aria-label={`Pair ${model} at ${host}`} onClick={() => {
            lastSent = { joined: flow.joined, id };
            setSent(lastSent);
            help.pair({ host, port, label: `Your ${model}` });
          }}>Pair</Button>
        </li>
      ))}
    </ul>
  );
}

function Step({ flow, help }: { flow: Flow; help: PairHelp }) {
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
          <strong>{board}</strong> is on <strong>{network}</strong>{url ? ` (${url})` : ""}.
        </p>
        <PairNow flow={flow} help={help} />
        <Actions />
      </>
    );
  }
  return <Button className="self-start" onClick={() => void findPorts()}>Choose USB port</Button>;
}

/** Puts Display Hub and WiFi on a board over its USB cable. */
export function BoardFlow(help: PairHelp) {
  const flow = useFlow();
  return (
    <section aria-label="Board setup over USB" className="flex flex-col gap-3">
      <SetupSteps current={stepNumber(flow)}>
        <Step flow={flow} help={help} />
      </SetupSteps>
    </section>
  );
}
