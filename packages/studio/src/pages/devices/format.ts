import type { Device, DeviceStatus, Library, LinkState, Screen } from "@display-hub/core";

export const linkWords: Record<LinkState, string> = {
  online: "Online",
  connecting: "Connecting",
  offline: "Offline",
  rejected: "Needs pairing again",
};

export const wifiWords = (rssi: number): string => (rssi >= -60 ? "strong" : rssi >= -72 ? "fair" : "weak");

export const brightnessPercent = (value: number): number => Math.max(1, Math.round((value / 255) * 100));

/** Battery and Wi-Fi in a sentence; empty when the display reports neither. */
export function healthWords(status: DeviceStatus | undefined): string {
  const parts: string[] = [];
  if (status && status.battery !== null && status.battery >= 0) {
    parts.push(`Battery ${status.battery}%${status.charging ? ", charging" : ""}`);
  }
  if (status?.link === "online" && status.rssi !== null) parts.push(`Wi-Fi ${wifiWords(status.rssi)}`);
  return parts.join(". ");
}

/** The screen on a display now, or, while it is away, the one its playlist would show. */
export function shownScreen(library: Library, device: Device, status: DeviceStatus | undefined): Screen | null {
  const items = library.playlists.find((p) => p.id === device.playlistId)?.items ?? [];
  const id = status?.screenId ?? items[status?.itemIndex ?? 0]?.screenId ?? items[0]?.screenId;
  return library.screens.find((s) => s.id === id) ?? null;
}

export const DEFAULT_PORT_TEXT = "7780";

/** A typed address as a pairing target, or what is wrong with it. */
export function parseTarget(host: string, port: string): { host: string; port: number } | { error: string } {
  let name = host.trim().replace(/^(ws|http)s?:\/\//, "").replace(/\/.*$/, "");
  let portText = port.trim();
  const inline = /^([^:]+):(\d+)$/.exec(name);
  if (inline) {
    name = inline[1]!;
    portText ||= inline[2]!;
  }
  if (!name || /\s/.test(name)) return { error: "Enter the display's address, such as 192.168.1.50." };
  const number = Number(portText || DEFAULT_PORT_TEXT);
  if (!Number.isInteger(number) || number < 1 || number > 65_535) return { error: "The port is a number from 1 to 65535." };
  return { host: name, port: number };
}
