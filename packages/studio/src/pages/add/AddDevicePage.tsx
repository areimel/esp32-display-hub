import type { ReactNode } from "react";
import type { PairHelp } from "@/app/App";
import { useHub } from "@/app/hub";
import { navigate } from "@/app/nav";
import { PageHeader } from "@/components/PageHeader";
import { cn } from "@/lib/utils";
import { AddByAddress } from "./AddByAddress";
import { FoundList } from "./FoundList";
import { PairingDialog } from "./PairingDialog";
import { usePairing } from "./usePairing";

const Section = ({ title, hint, children }: { title: string; hint: string; children: ReactNode }) => (
  <section aria-label={title} className="flex min-w-0 flex-col gap-3 rounded-lg border bg-card p-4">
    <div>
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">{hint}</p>
    </div>
    {children}
  </section>
);

/** The two ways to get a display: pair one on the network, or set up a board over USB. */
export function AddDevicePage({ boardSetup }: { boardSetup?: (help: PairHelp) => ReactNode }) {
  const { state } = useHub();
  const pairing = usePairing();
  const pair: PairHelp["pair"] = (target) => void pairing.start(target);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 p-4 sm:p-6">
      <PageHeader
        title="Add Device"
        description={boardSetup
          ? "Pair a display that already runs Display Hub, or install it on a new board first."
          : "Pair a display that already runs Display Hub."}
      />
      <div className={cn("grid items-start gap-4", boardSetup ? "lg:grid-cols-2" : "max-w-2xl")}>
        <Section title="Pair a display on your network" hint="Displays that are powered on and on your Wi-Fi show up here.">
          <FoundList found={state.found} onPair={pair} />
          <details className="border-t pt-3">
            <summary className="cursor-pointer rounded-sm text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Don't see it? Add it by address
            </summary>
            <div className="pt-3"><AddByAddress onPair={pair} /></div>
          </details>
        </Section>
        {boardSetup && (
          <Section title="Set up a new board over USB" hint="Installs Display Hub on a board and puts it on your Wi-Fi.">
            {boardSetup({ found: state.found, paired: state.library.devices, pair, showDevices: () => navigate("devices") })}
          </Section>
        )}
      </div>
      <PairingDialog pairing={pairing} />
    </div>
  );
}
