import { type Device, type HubState } from "@display-hub/core";
import { brightnessPercent, healthWords, linkWords } from "@display-hub/studio/devices";
import { table } from "../output.ts";

/** A paired display as both outputs describe it. */
export function displayReport(state: HubState, device: Device) {
  const status = state.status[device.id];
  const screen = state.library.screens.find((s) => s.id === status?.screenId);
  const playlist = state.library.playlists.find((p) => p.id === device.playlistId);
  return {
    id: device.id,
    name: device.name,
    model: device.model,
    address: `${device.host}:${device.port}`,
    panel: device.panel,
    link: status?.link ?? "offline",
    screen: screen ? { id: screen.id, name: screen.name } : null,
    playlist: playlist ? { id: playlist.id, name: playlist.name } : null,
    battery: status?.battery ?? null,
    charging: status?.charging ?? false,
    rssi: status?.rssi ?? null,
    brightness: brightnessPercent(device.brightness),
    error: status?.error ?? null,
  };
}

export function displayLines(reports: ReturnType<typeof displayReport>[]): string {
  const rows = reports.map((r) => {
    const health = healthWords({ link: r.link, battery: r.battery, charging: r.charging, rssi: r.rssi, screenId: null, itemIndex: 0, error: null });
    return [r.name, linkWords[r.link], r.screen?.name ?? "-", r.playlist?.name ?? "none", `${r.brightness}%`, [health, r.error].filter(Boolean).join(". "), r.id];
  });
  return table([["Display", "Link", "Showing", "Playlist", "Bright", "Notes", "Id"], ...rows]);
}
