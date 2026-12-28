import type { Device, DeviceStatus, LinkState, Playlist } from "@display-hub/core";
import { describePanel } from "../../components/panels";

export const linkWords: Record<LinkState, string> = {
  online: "Online",
  connecting: "Connecting",
  offline: "Offline",
  rejected: "Needs pairing again",
};

export const wifiWords = (rssi: number): string => (rssi >= -60 ? "strong" : rssi >= -72 ? "fair" : "weak");

export const brightnessPercent = (value: number): number => Math.max(1, Math.round((value / 255) * 100));

/** The battery when the display has one, else its Wi-Fi while online; empty when neither is known. */
export function healthWords(status: DeviceStatus | undefined): string {
  if (status && status.battery !== null && status.battery >= 0) {
    return `Battery ${status.battery}%${status.charging ? ", charging" : ""}`;
  }
  return status?.link === "online" && status.rssi !== null ? `Wi-Fi ${wifiWords(status.rssi)}` : "";
}

/** A display's one status line: its link, what it is, and its health. */
export function statusLine(device: Pick<Device, "model" | "panel">, status: DeviceStatus | undefined): string {
  return [linkWords[status?.link ?? "offline"], `${device.model}, ${describePanel(device.panel)}`, healthWords(status)]
    .filter(Boolean)
    .join(" · ");
}

/** "2 of 7": the page a display is on; null until it says which. */
export function pagePosition(playlist: Playlist, status: DeviceStatus | undefined): string | null {
  const at = playlist.pages.findIndex((page) => page.id === status?.pageId);
  return at < 0 ? null : `${at + 1} of ${playlist.pages.length}`;
}
