/** Names and shapes shared by main, the preloads and the renderer. No imports from Electron or Node. */
export const HUB_INVOKE = "hub:invoke";
export const HUB_STATE = "hub:state";
export const SERIAL_PORTS = "serial:ports";
export const SERIAL_CHOOSE = "serial:choose";
export const FRAME_READY = "frame:ready";
export const FRAME_JOB = "frame:job";
export const FRAME_DONE = "frame:done";

export type Reply = { ok: true; value: unknown } | { ok: false; message: string };
export interface SerialChoice { portId: string; label: string }

/** `window.displayHub`. */
export interface Bridge {
  invoke(method: string, args: unknown[]): Promise<Reply>;
  onState(listener: (state: unknown) => void): () => void;
  /** The list to pick from while a port request is waiting; null when none is. */
  onSerialPorts(listener: (ports: SerialChoice[] | null) => void): () => void;
  /** An empty id cancels the request. */
  chooseSerialPort(portId: string): void;
}

/** `window.frameHost`, in the hidden drawing page only. */
export interface FrameHost {
  onJob(listener: (id: number, job: unknown) => void): void;
  done(reply: { id: number; rgba: Uint8ClampedArray } | { id: number; error: string }): void;
  ready(): void;
}
