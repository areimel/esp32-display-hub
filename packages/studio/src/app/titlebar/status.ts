import type { DeviceStatus } from "@display-hub/core";

/** What the title bar and the Devices page say about the paired displays. */
export function displayStatus(devices: readonly { id: string }[], status: Readonly<Record<string, Pick<DeviceStatus, "link"> | undefined>>): { text: string; online: number } {
  const online = devices.filter((device) => status[device.id]?.link === "online").length;
  return { text: devices.length ? `${online} of ${devices.length} online` : "No displays", online };
}
