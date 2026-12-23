import type { DeviceLook } from "../types";

/**
 * Every devices/<id>.ts is registered by being there: each exports one
 * DeviceLook (any export name). To add a device, add its file.
 */
const files = import.meta.glob<Record<string, DeviceLook>>(["./*.ts", "!./index.ts"], { eager: true });

export const devices: Record<string, DeviceLook> = Object.fromEntries(
  Object.values(files)
    .flatMap((file) => Object.values(file))
    .map((device) => [device.id, device]),
);

export const DEVICE_IDS = Object.keys(devices).sort();

export function deviceFor(id: string): DeviceLook {
  const device = devices[id];
  if (!device) throw new Error(`No 3D device "${id}"; known: ${DEVICE_IDS.join(", ")}`);
  return device;
}
