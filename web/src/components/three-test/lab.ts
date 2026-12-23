/** Client-side state shared by the workbench's scripts: the selected device and its live viewer. */
import type { Device3DViewer } from "../../lib/device3d/types";

export interface LabDeviceData {
  id: string;
  name: string;
  glb: string;
  aspect: number;
  screen: string;
  pixels: [number, number];
  scale: number;
  round: boolean;
  label: string;
  views: Record<string, string>;
}

type Listener = (viewer: Device3DViewer | null, device: LabDeviceData) => void;

const listeners = new Set<Listener>();
let current: { viewer: Device3DViewer | null; device: LabDeviceData } | undefined;

export const labDevices = (): LabDeviceData[] => JSON.parse(document.getElementById("lab-data")!.textContent!);

/** The viewer changed: a new mount, or null while remounting or when 3D is unavailable. */
export function setLabViewer(viewer: Device3DViewer | null, device: LabDeviceData): void {
  current = { viewer, device };
  listeners.forEach((l) => l(viewer, device));
}

/** Calls back now (if a state exists) and on every change. Returns unsubscribe. */
export function onLabViewer(listener: Listener): () => void {
  listeners.add(listener);
  if (current) listener(current.viewer, current.device);
  return () => listeners.delete(listener);
}

/** Shows the `[data-for-device]` blocks of the selected device only. */
export function showDevice(id: string): void {
  for (const el of document.querySelectorAll<HTMLElement>("[data-for-device]")) el.hidden = el.dataset.forDevice !== id;
}
