// Where the "Set up a new display" flow is. It lives outside React, so leaving the page loses nothing.
import { useSyncExternalStore } from "react";
import { messageOf } from "@/app/hub";
import type { FirmwareBoard, FlashResult, NetworkChoice, Progress, UsbPort, WifiResult } from "../../electron/setup/types.ts";
import { boardSetup } from "./client.ts";

export interface Flow {
  stage: "idle" | "port" | "install" | "wifi" | "joined";
  loading: boolean;
  ports: UsbPort[];
  boards: FirmwareBoard[] | null;
  port: UsbPort | null;
  board: string;
  backup: boolean;
  erase: boolean;
  /** The WiFi form, without the password: that stays in the form and goes with it. */
  saved: string | null;
  ssid: string;
  remember: boolean;
  installed: FlashResult | null;
  joined: WifiResult | null;
  /** The job this page started. Progress without one is someone else's job, such as `dhub`. */
  job: "install" | "wifi" | null;
  progress: Progress | null;
  stopping: boolean;
  error: string | null;
}

const start: Flow = {
  stage: "idle", loading: false, ports: [], boards: null, port: null, board: "", backup: true, erase: false,
  saved: null, ssid: "", remember: false, installed: null, joined: null, job: null, progress: null, stopping: false, error: null,
};

let flow = start;
/** The last step seen, which outlives the progress: it says what a stop or failure interrupted. */
let lastStep: Progress["step"] | null = null;
const listeners = new Set<() => void>();

export function update(patch: Partial<Flow>): void {
  flow = { ...flow, ...patch };
  for (const listener of listeners) listener();
}

window.displayHub.onSetupProgress((progress) => {
  if (progress) lastStep = progress.step;
  // Someone else's job ending takes "Stopping" with it; our own clears it when its call returns.
  update(!progress && flow.job === null ? { progress, stopping: false } : { progress });
});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useFlow = (): Flow => useSyncExternalStore(subscribe, () => flow);

/** Back to the beginning. A job that is running is not affected. */
export const close = (): void => update({ ...start, job: flow.job, progress: flow.progress });

/** Back to the choice of port, keeping what was listed and what was installed. */
export const toPorts = (): void => update({ stage: "port", error: null });

export async function findPorts(): Promise<void> {
  if (flow.loading) return;
  update({ stage: "port", loading: true, error: null, installed: null, joined: null });
  try {
    const [ports, boards] = await Promise.all([boardSetup.ports(), boardSetup.boards()]);
    update({ loading: false, ports, boards, port: ports.find((p) => p.name === flow.port?.name && p.id === flow.port.id) ?? null });
  } catch (error) {
    update({ loading: false, ports: [], port: null, error: messageOf(error) });
  }
}

/** Runs one job. `after` says where to go when it worked; a failure stays on the form it came from. */
async function run<T>(job: "install" | "wifi", work: () => Promise<T>, after: (value: T) => Partial<Flow>): Promise<void> {
  lastStep = null;
  update({ job, error: null, stopping: false });
  try {
    const value = await work();
    update({ job: null, stopping: false, ...after(value) });
  } catch (error) {
    const unfinished = job === "install" && (lastStep === "erasing" || lastStep === "writing");
    // Main's message also says where the backup is, so it is added to, not replaced.
    const message = messageOf(error).replace(/^Stopped\./, unfinished ? "Stopped. Install again before you use the board." : "Stopped.");
    update({ job: null, stopping: false, error: message });
  }
}

const portRef = ({ name, id }: UsbPort) => ({ name, id });

export function install(): Promise<void> {
  const { port, board, backup, erase } = flow;
  if (!port || !board) return Promise.resolve();
  return run("install", () => boardSetup.flash({ port: portRef(port), board, backup, erase }), (installed) => ({ stage: "wifi", installed }));
}

export function join(network: NetworkChoice): Promise<void> {
  const { port } = flow;
  if (!port) return Promise.resolve();
  return run("wifi", () => boardSetup.wifi({ port: portRef(port), network }), (joined) => ({ stage: "joined", joined }));
}

export async function stop(): Promise<void> {
  update({ stopping: true });
  try {
    await boardSetup.cancel();
  } catch (error) {
    update({ stopping: false, error: messageOf(error) });
  }
}
