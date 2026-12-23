import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { CLI_CONFIGURE, CLI_COPY, CLI_STATUS, HUB_INVOKE, HUB_STATE, SERIAL_CHOOSE, SERIAL_PORTS, type Bridge } from "./ipc/channels.ts";

/** Subscribes without ever handing the page the IPC event object. */
function on<T>(channel: string, listener: (value: T) => void): () => void {
  const forward = (_event: IpcRendererEvent, value: T): void => listener(value);
  ipcRenderer.on(channel, forward);
  return () => void ipcRenderer.removeListener(channel, forward);
}

const bridge: Bridge = {
  invoke: (method, args) => ipcRenderer.invoke(HUB_INVOKE, method, args),
  onState: (listener) => on(HUB_STATE, listener),
  onSerialPorts: (listener) => on(SERIAL_PORTS, listener),
  chooseSerialPort: (portId) => ipcRenderer.send(SERIAL_CHOOSE, portId),
  cli: {
    status: () => ipcRenderer.invoke(CLI_STATUS),
    configure: (settings) => ipcRenderer.invoke(CLI_CONFIGURE, settings),
    copy: (command) => ipcRenderer.invoke(CLI_COPY, command),
  },
};
contextBridge.exposeInMainWorld("displayHub", bridge);
