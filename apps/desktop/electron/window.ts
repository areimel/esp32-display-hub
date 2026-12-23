import { app, BrowserWindow, screen } from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { appIcon } from "./icons.ts";
import { MIN_SIZE, restoreBounds } from "./windowState.ts";

function savedBounds(path: string): unknown {
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; }
}

export function createStudioWindow(url: string, onClose: (event: Electron.Event, window: BrowserWindow) => void): BrowserWindow {
  const statePath = join(app.getPath("userData"), "window.json");
  const window = new BrowserWindow({
    ...restoreBounds(savedBounds(statePath), screen.getAllDisplays().map((d) => d.workArea)),
    minWidth: MIN_SIZE.width, minHeight: MIN_SIZE.height,
    title: "Display Hub",
    icon: appIcon(),
    show: false,
    backgroundColor: "#141310",
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const save = (): void => {
    try { writeFileSync(statePath, JSON.stringify(window.getNormalBounds())); } catch { /* only a convenience */ }
  };
  window.on("close", (event) => { save(); onClose(event, window); });
  window.once("ready-to-show", () => window.show());
  // A dead page cannot be shown again; without this the tray would keep reopening a blank window.
  window.webContents.on("render-process-gone", () => window.destroy());
  window.webContents.once("did-fail-load", () => window.show());
  window.loadURL(url).catch(() => undefined);
  return window;
}
