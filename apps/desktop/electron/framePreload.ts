import { contextBridge, ipcRenderer } from "electron";
import { FRAME_DONE, FRAME_JOB, FRAME_READY, type FrameHost } from "./ipc/channels.ts";

const host: FrameHost = {
  onJob: (listener) => void ipcRenderer.on(FRAME_JOB, (_event, id: number, job: unknown) => listener(id, job)),
  done: (reply) => ipcRenderer.send(FRAME_DONE, reply),
  ready: () => ipcRenderer.send(FRAME_READY),
};
contextBridge.exposeInMainWorld("frameHost", host);
