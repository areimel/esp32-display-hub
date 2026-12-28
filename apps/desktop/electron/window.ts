import { app, BrowserWindow, nativeTheme, screen } from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { windowBackground } from "./appearance.ts";
import { appIcon } from "./icons.ts";
import { WINDOW_CHANGED } from "./ipc/channels.ts";
import { windowState } from "./windowControl.ts";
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
    backgroundColor: windowBackground(nativeTheme.shouldUseDarkColors),
    // The studio's top bar is the title bar. macOS keeps its traffic lights, centred in that 44 px.
    ...(process.platform === "darwin"
      ? { titleBarStyle: "hiddenInset" as const, trafficLightPosition: { x: 14, y: 15 } }
      : { frame: false }),
    webPreferences: { preload: join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const save = (): void => {
    try { writeFileSync(statePath, JSON.stringify(window.getNormalBounds())); } catch { /* only a convenience */ }
  };
  window.on("close", (event) => { save(); onClose(event, window); });
  window.once("ready-to-show", () => window.show());
  const tell = (): void => {
    if (!window.isDestroyed()) window.webContents.send(WINDOW_CHANGED, windowState(window));
  };
  for (const name of ["maximize", "unmaximize", "enter-full-screen", "leave-full-screen", "focus", "blur"] as const) {
    window.on(name as "focus", tell); // the cast only picks one of on()'s overloads
  }
  // A changed choice, or the system going light or dark while following it.
  const paint = (): void => {
    if (!window.isDestroyed()) window.setBackgroundColor(windowBackground(nativeTheme.shouldUseDarkColors));
  };
  nativeTheme.on("updated", paint);
  window.on("closed", () => nativeTheme.removeListener("updated", paint));
  // A dead page cannot be shown again; without this the tray would keep reopening a blank window.
  window.webContents.on("render-process-gone", () => window.destroy());
  window.webContents.once("did-fail-load", () => window.show());
  window.loadURL(url).catch(() => undefined);
  return window;
}
