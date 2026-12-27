// Where the "Set up a new display" flow is. It lives outside React, so leaving the page loses nothing.
import { useSyncExternalStore } from "react";
import { messageOf } from "@/app/hub";
import type { FirmwareBoard, FlashResult, NetworkChoice, Progress, UsbPort, WifiResult } from "../../electron/setup/types.ts";
import { boardSetup } from "./client.ts";

/** A board that is on its network, after an install or a WiFi-only job. `board` is its name. */
export interface Joined {
  board: string;
  network: string;
  url: string | null;
}

export interface Flow {
  /** "wifi" is WiFi again after an install that did not join; "done" is an install that left WiFi alone. */
  stage: "idle" | "port" | "install" | "wifi" | "joined" | "done";
  loading: boolean;
  ports: UsbPort[];
  boards: FirmwareBoard[] | null;
  port: UsbPort | null;
  board: string;
  backup: boolean;
  erase: boolean;
  installed: FlashResult | null;
  joined: Joined | null;
  /** The job this page started. Progress without one is someone else's job, such as `dhub`. */
  job: "install" | "wifi" | null;
  progress: Progress | null;
  stopping: boolean;
  error: string | null;
}

const start: Flow = {
  stage: "idle", loading: false, ports: [], boards: null, port: null, board: "", backup: true, erase: false,
  installed: null, joined: null, job: null, progress: null, stopping: false, error: null,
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

/** `network` is the one the board joins once it has the firmware; null leaves its WiFi as it is. */
export function install(network: NetworkChoice | null): Promise<void> {
  const { port, board, backup, erase } = flow;
  if (!port || !board) return Promise.resolve();
  return run("install", () => boardSetup.flash({ port: portRef(port), board, backup, erase, network }), afterInstall);
}

/** An install that did not join is still an install: WiFi is offered again, with the reason, and nothing is undone. */
function afterInstall(installed: FlashResult): Partial<Flow> {
  const wifi = installed.wifi;
  if (wifi === null) return { stage: "done", installed, error: null };
  if (!wifi.joined) return { stage: "wifi", installed, error: wifi.message };
  return { stage: "joined", installed, joined: { board: installed.board, network: wifi.network, url: null } };
}

export function join(network: NetworkChoice): Promise<void> {
  const { port } = flow;
  if (!port) return Promise.resolve();
  const name = "saved" in network ? network.saved : network.ssid;
  return run("wifi", () => boardSetup.wifi({ port: portRef(port), network }), (result: WifiResult) => ({
    stage: "joined", joined: { board: result.name, network: name, url: result.url },
  }));
}

export async function stop(): Promise<void> {
  update({ stopping: true });
  try {
    await boardSetup.cancel();
  } catch (error) {
    update({ stopping: false, error: messageOf(error) });
  }
}
