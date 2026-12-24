import { contextBridge, ipcRenderer } from "electron";
import { SETUP_DONE, SETUP_JOB, SETUP_TELL, type SetupHost } from "./setup/channels.ts";
import type { PageJob } from "./setup/types.ts";

const host: SetupHost = {
  onJob: (listener) => void ipcRenderer.on(SETUP_JOB, (_event, job: PageJob) => listener(job)),
  tell: (event) => ipcRenderer.invoke(SETUP_TELL, event),
  done: (reply) => ipcRenderer.invoke(SETUP_DONE, reply),
};
contextBridge.exposeInMainWorld("setupHost", host);
