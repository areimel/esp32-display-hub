import { MonitorSmartphone, Plus } from "lucide-react";
import { useHub } from "@/app/hub";
import { navigate } from "@/app/nav";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { PairingDialog } from "@/pages/add/PairingDialog";
import { usePairing } from "@/pages/add/usePairing";
import { Button } from "@/ui/button";
import { DeviceCard } from "./DeviceCard";
import { FoundBanner } from "./FoundBanner";

const addButton = (
  <Button onClick={() => navigate("add")}><Plus aria-hidden /> Add device</Button>
);

export function DevicesPage() {
  const { state } = useHub();
  const pairing = usePairing(); // only for "Pair again"; new displays are paired on Add Device
  const { devices } = state.library;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 p-4 sm:p-6">
      <PageHeader title="Devices" actions={addButton} />
      <FoundBanner found={state.found} />

      {devices.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] items-start gap-4">
          {devices.map((device) => (
            <DeviceCard
              key={device.id}
              device={device}
              status={state.status[device.id]}
              onPairAgain={(d) => void pairing.start({ host: d.host, port: d.port, label: d.name })}
            />
          ))}
        </div>
      ) : (
        <EmptyState icon={<MonitorSmartphone />} title="No displays yet" action={addButton}>
          Go to Add Device to pair a display, or to set up a new board.
        </EmptyState>
      )}

      <PairingDialog pairing={pairing} />
    </div>
  );
}
