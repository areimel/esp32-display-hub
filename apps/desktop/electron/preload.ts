import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { CLI_CONFIGURE, CLI_COPY, CLI_STATUS, HUB_INVOKE, HUB_STATE, SETUP_CALL, SETUP_CURRENT, SETUP_PROGRESS, type Bridge } from "./ipc/channels.ts";
import type { Progress } from "./setup/types.ts";

/** Subscribes without ever handing the page the IPC event object. */
function on<T>(channel: string, listener: (value: T) => void): () => void {
  const forward = (_event: IpcRendererEvent, value: T): void => listener(value);
  ipcRenderer.on(channel, forward);
  return () => void ipcRenderer.removeListener(channel, forward);
}

const bridge: Bridge = {
  invoke: (method, args) => ipcRenderer.invoke(HUB_INVOKE, method, args),
  onState: (listener) => on(HUB_STATE, listener),
  setup: (method, args) => ipcRenderer.invoke(SETUP_CALL, method, args),
  onSetupProgress: (listener) => {
    let heard = false;
    const stop = on<Progress | null>(SETUP_PROGRESS, (progress) => {
      heard = true;
      listener(progress);
    });
    // A reloaded window joins a job that is already running.
    void ipcRenderer.invoke(SETUP_CURRENT).then((progress: Progress | null) => { if (progress && !heard) listener(progress); });
    return stop;
  },
  cli: {
    status: () => ipcRenderer.invoke(CLI_STATUS),
    configure: (settings) => ipcRenderer.invoke(CLI_CONFIGURE, settings),
    copy: (command) => ipcRenderer.invoke(CLI_COPY, command),
  },
};
contextBridge.exposeInMainWorld("displayHub", bridge);
