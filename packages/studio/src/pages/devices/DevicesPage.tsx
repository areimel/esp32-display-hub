import type { ReactNode } from "react";
import { MonitorSmartphone } from "lucide-react";
import { useHub } from "@/app/hub";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { AddByAddress } from "./AddByAddress";
import { DeviceTile } from "./DeviceTile";
import { FoundList } from "./FoundList";
import { PairingDialog } from "./PairingDialog";
import { usePairing } from "./usePairing";

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex min-w-0 flex-col gap-3">
    <h2 className="font-display text-xl font-semibold">{title}</h2>
    {children}
  </section>
);

export function DevicesPage({ wifiSetup }: { wifiSetup?: ReactNode }) {
  const { state } = useHub();
  const pairing = usePairing();
  const { devices } = state.library;
  const online = devices.filter((d) => state.status[d.id]?.link === "online").length;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 p-4 sm:p-6">
      <PageHeader title="Devices" description={devices.length ? `${online} of ${devices.length} online` : "Your displays show up here."} />

      {devices.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-x-8 gap-y-10">
          {devices.map((device) => (
            <DeviceTile
              key={device.id}
              device={device}
              status={state.status[device.id]}
              onPairAgain={(d) => void pairing.start({ host: d.host, port: d.port, label: d.name })}
            />
          ))}
        </div>
      ) : (
        <EmptyState icon={<MonitorSmartphone />} title="No displays yet">
          Power on a display that is set up for Display Hub, then pair it below.
        </EmptyState>
      )}

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <Section title="Found on your network">
          <FoundList found={state.found} onPair={(t) => void pairing.start(t)} />
        </Section>
        <div className="flex min-w-0 flex-col gap-8">
          <Section title="Add by address">
            <AddByAddress onPair={(t) => void pairing.start(t)} />
          </Section>
          {wifiSetup && <Section title="Set up a new display">{wifiSetup}</Section>}
        </div>
      </div>

      <PairingDialog pairing={pairing} />
    </div>
  );
}
