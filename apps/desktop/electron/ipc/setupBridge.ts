import { ipcMain, type BrowserWindow } from "electron";
import type { Setup } from "../setup/index.ts";
import { setupMethods } from "../setup/methods.ts";
import { fromStudio } from "./bridge.ts";
import { SETUP_CALL, SETUP_CURRENT, SETUP_PROGRESS } from "./channels.ts";
import { callChecked } from "./methods.ts";

/** Board setup for the studio window. The page itself is never given a serial port. */
export function registerSetupBridge(setup: Setup, studio: () => BrowserWindow | null, origin: string): () => void {
  ipcMain.handle(SETUP_CALL, (event, method: unknown, args: unknown) =>
    fromStudio(event, studio(), origin) ? callChecked(setupMethods, setup, method, args) : { ok: false, message: "Refused." });
  ipcMain.handle(SETUP_CURRENT, (event) => (fromStudio(event, studio(), origin) ? setup.current() : null));
  const unsubscribe = setup.onProgress((progress) => {
    const window = studio();
    if (window && !window.isDestroyed()) window.webContents.send(SETUP_PROGRESS, progress);
  });
  return () => {
    unsubscribe();
    ipcMain.removeHandler(SETUP_CALL);
    ipcMain.removeHandler(SETUP_CURRENT);
  };
}
