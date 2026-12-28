import type { FoundDevice } from "@display-hub/core";
import { navigate } from "@/app/nav";
import { Button } from "@/ui/button";

/** Says that unpaired displays are on the network and leads to where they are paired. */
export function FoundBanner({ found }: { found: FoundDevice[] }) {
  const fresh = found.filter((device) => !device.paired);
  if (!fresh.length) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-2.5">
      <p className="min-w-0">
        <strong className="font-semibold">{fresh.length === 1 ? "1 new display" : `${fresh.length} new displays`}</strong>{" "}
        <span className="text-muted-foreground">found on your network: {fresh.map((d) => d.model).join(", ")}</span>
      </p>
      <Button variant="outline" size="sm" onClick={() => navigate("add")}>Pair…</Button>
    </div>
  );
}
