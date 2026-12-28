import { type ReactNode, useMemo, useState } from "react";
import type { Settings } from "@display-hub/core";
import { RefreshCw } from "lucide-react";
import { appearanceModes, type AppearanceMode, modeLabels, useAppearance } from "@/app/appearance";
import { useAction, useHub } from "@/app/hub";
import { PageHeader } from "@/components/PageHeader";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { Choice } from "./Choice";
import { LocationSearch } from "./LocationSearch";
import { SettingsRow } from "./SettingsRow";
import { NativeSelect } from "@/ui/native-select";
import { timeZones, zoneLabel } from "./timeZones";

export function SettingsPage({ extraRows }: { extraRows?: ReactNode }) {
  const { api, state } = useHub();
  const run = useAction();
  const appearance = useAppearance();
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
      <PageHeader title="Settings" description="Location, units and time apply to every widget on every display." />
      <SettingsRow title="Appearance" hint="Changes how this app looks, not your displays.">
        <Choice label="Appearance" value={appearance.mode ?? ""} options={appearanceModes.map((mode) => [mode, modeLabels[mode]])}
          onChange={(mode) => appearance.choose(mode as AppearanceMode)} />
      </SettingsRow>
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
        <NativeSelect
          aria-label="Time zone"
          value={settings.timeZone ?? ""}
          onChange={(e) => save({ timeZone: e.target.value || null })}
          className="max-w-md"
        >
          <option value="">Same as this device</option>
          {zones.map((zone) => <option key={zone} value={zone}>{zoneLabel(zone)}</option>)}
        </NativeSelect>
      </SettingsRow>
      <SettingsRow title="Weather and news" hint="Fetched by itself; refresh if you do not want to wait.">
        <Button variant="outline" disabled={refreshing} onClick={() => void refresh()}>
          <RefreshCw aria-hidden className={cn(refreshing && "animate-spin motion-reduce:animate-none")} />
          Refresh now
        </Button>
        {failed?.state === "error" && <p role="alert" className="text-sm text-destructive">{failed.message}</p>}
      </SettingsRow>
      {extraRows}
    </div>
  );
}
