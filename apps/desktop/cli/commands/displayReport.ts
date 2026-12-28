import { showLabel, type Device, type HubState, type Show } from "@display-hub/core";
import { brightnessPercent, healthWords, linkWords } from "@display-hub/studio/devices";
import { table } from "../output.ts";

/** What a display is set to show, with its name; null for nothing. */
function showing(state: HubState, show: Show) {
  const name = showLabel(state.library, show);
  return show && name !== null ? { ...show, name } : null;
}

/** A paired display as both outputs describe it. */
export function displayReport(state: HubState, device: Device) {
  const status = state.status[device.id];
  const shown = showing(state, device.show);
  const playlist = shown?.kind === "playlist" ? state.library.playlists.find((p) => p.id === shown.id) : undefined;
  // The status can still name a page of a playlist the display no longer plays.
  const pageAt = playlist?.pages.findIndex((page) => page.id === status?.pageId) ?? -1;
  return {
    id: device.id,
    name: device.name,
    model: device.model,
    address: `${device.host}:${device.port}`,
    panel: device.panel,
    link: status?.link ?? "offline",
    showing: shown,
    /** The playlist page on the display now, counted from 1. */
    page: playlist && pageAt >= 0 ? { id: playlist.pages[pageAt]!.id, number: pageAt + 1, of: playlist.pages.length } : null,
    battery: status?.battery ?? null,
    charging: status?.charging ?? false,
    rssi: status?.rssi ?? null,
    brightness: brightnessPercent(device.brightness),
    error: status?.error ?? null,
  };
}

export type DisplayReport = ReturnType<typeof displayReport>;

export const showingWords = ({ showing: shown }: DisplayReport): string =>
  !shown ? "nothing" : `${shown.kind} ${shown.name}${shown.kind === "widget" && shown.theme === "light" ? " (light)" : ""}`;

export function displayLines(reports: DisplayReport[]): string {
  const rows = reports.map((r) => {
    const health = healthWords({ link: r.link, battery: r.battery, charging: r.charging, rssi: r.rssi, pageId: null, pageIndex: 0, error: null });
    const page = r.page ? `${r.page.number} of ${r.page.of}` : "-";
    return [r.name, linkWords[r.link], showingWords(r), page, `${r.brightness}%`, [health, r.error].filter(Boolean).join(". "), r.id];
  });
  return table([["Display", "Link", "Showing", "Page", "Bright", "Notes", "Id"], ...rows]);
}
