import type { HubApi } from "@display-hub/core";
import { ipcMain, type BrowserWindow, type IpcMainEvent, type IpcMainInvokeEvent } from "electron";
import { HUB_INVOKE, HUB_STATE } from "./channels.ts";
import { dispatch } from "./methods.ts";

/** True only for the top frame of the studio window showing our own page. */
export function fromStudio(event: IpcMainEvent | IpcMainInvokeEvent, window: BrowserWindow | null, origin: string): boolean {
  if (!window || window.isDestroyed() || !event.senderFrame) return false;
  return event.senderFrame === window.webContents.mainFrame && event.senderFrame.url.startsWith(`${origin}/`);
}

export function registerHubBridge(hub: HubApi, studio: () => BrowserWindow | null, origin: string): () => void {
  ipcMain.handle(HUB_INVOKE, (event, method: unknown, args: unknown) =>
    fromStudio(event, studio(), origin) ? dispatch(hub, method, args) : { ok: false, message: "Refused." });
  const unsubscribe = hub.subscribe((state) => {
    const window = studio();
    if (window && !window.isDestroyed()) window.webContents.send(HUB_STATE, state);
  });
  return () => {
    unsubscribe();
    ipcMain.removeHandler(HUB_INVOKE);
  };
}
