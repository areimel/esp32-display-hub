import { useMemo, useState } from "react";
import type { Settings } from "@display-hub/core";
import { RefreshCw } from "lucide-react";
import { useAction, useHub } from "@/app/hub";
import { PageHeader } from "@/components/PageHeader";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";
import { LocationSearch } from "./LocationSearch";
import { SettingsRow } from "./SettingsRow";
import { timeZones, zoneLabel } from "./timeZones";

/** A pair of options where one is always on. */
function Choice({ label, value, options, onChange }:
  { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return (
    <ToggleGroup type="single" variant="outline" aria-label={label} value={value} onValueChange={(v) => v && onChange(v)}>
      {options.map(([id, text]) => (
        <ToggleGroupItem key={id} value={id} className="px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
          {text}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function SettingsPage() {
  const { api, state } = useHub();
  const run = useAction();
  const [refreshing, setRefreshing] = useState(false);
  const { settings } = state.library;
  const zones = useMemo(() => timeZones(settings.timeZone), [settings.timeZone]);
  const save = (patch: Partial<Settings>) => void run(() => api.saveSettings({ ...settings, ...patch }));
  const failed = [state.data.weather, ...Object.values(state.data.news)].find((d) => d?.state === "error");

  const refresh = async () => {
    setRefreshing(true);
    await run(() => api.refreshData(), "Weather and news refreshed");
    setRefreshing(false);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col p-4 sm:p-6">
      <PageHeader title="Settings" description="These apply to every screen on every display." />
      <SettingsRow title="Location" hint="Where the weather comes from.">
        <LocationSearch location={settings.location} onChoose={(location) => save({ location })} />
      </SettingsRow>
      <SettingsRow title="Units" hint="Temperature and wind speed.">
        <Choice label="Units" value={settings.units} options={[["imperial", "°F, mph"], ["metric", "°C, km/h"]]}
          onChange={(units) => save({ units: units as Settings["units"] })} />
      </SettingsRow>
      <SettingsRow title="Clock" hint="How hours are written.">
        <Choice label="Clock" value={settings.hour24 ? "24" : "12"} options={[["12", "12-hour"], ["24", "24-hour"]]}
          onChange={(v) => save({ hour24: v === "24" })} />
      </SettingsRow>
      <SettingsRow title="Time zone" hint="Used by every clock and date.">
        <select
          aria-label="Time zone"
          value={settings.timeZone ?? ""}
          onChange={(e) => save({ timeZone: e.target.value || null })}
          className="h-9 w-full max-w-md rounded-md border border-input bg-popover px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <option value="">Same as this computer</option>
          {zones.map((zone) => <option key={zone} value={zone}>{zoneLabel(zone)}</option>)}
        </select>
      </SettingsRow>
      <SettingsRow title="Weather and news" hint="Fetched by itself; refresh if you do not want to wait.">
        <Button variant="outline" disabled={refreshing} onClick={() => void refresh()}>
          <RefreshCw aria-hidden className={cn(refreshing && "animate-spin motion-reduce:animate-none")} />
          Refresh now
        </Button>
        {failed?.state === "error" && <p role="alert" className="text-sm text-destructive">{failed.message}</p>}
      </SettingsRow>
    </div>
  );
}
