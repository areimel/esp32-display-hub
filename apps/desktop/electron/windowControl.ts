/** Doing what the title bar, the app menu and the keyboard ask. No values from Electron, so it runs in tests. */
import type { BrowserWindow } from "electron";
import { actionAllowed, type WindowAction, type WindowState } from "./ipc/windowActions.ts";

export interface ControlHost {
  window: () => BrowserWindow | null;
  quit: () => void;
  packaged: boolean;
}

const ZOOM_STEP = 0.5;

/** The one way an action is run, whether it came from the page or from a keyboard shortcut. */
export function runWindowAction(action: WindowAction, host: ControlHost): void {
  if (!actionAllowed(action, host.packaged)) throw new Error("That action is not available.");
  // Through the app, so an unsaved draft is asked about (quit.ts). A window may not even exist.
  if (action === "quit") return host.quit();
  const window = host.window();
  if (!window) return;
  const contents = window.webContents;
  switch (action) {
    case "minimize": return window.minimize();
    case "toggle-maximize": return window.isMaximized() ? window.unmaximize() : window.maximize();
    // A plain close: it hides to the tray exactly as the system's own button did.
    case "close": return window.close();
    case "undo": return contents.undo();
    case "redo": return contents.redo();
    case "cut": return contents.cut();
    case "copy": return contents.copy();
    case "paste": return contents.paste();
    case "select-all": return contents.selectAll();
    case "zoom-in": return contents.setZoomLevel(contents.getZoomLevel() + ZOOM_STEP);
    case "zoom-out": return contents.setZoomLevel(contents.getZoomLevel() - ZOOM_STEP);
    case "zoom-reset": return contents.setZoomLevel(0);
    case "toggle-fullscreen": return window.setFullScreen(!window.isFullScreen());
    case "reload": return contents.reload();
    case "toggle-devtools": return contents.toggleDevTools();
  }
}

export const windowState = (window: BrowserWindow): WindowState =>
  ({ maximized: window.isMaximized(), fullscreen: window.isFullScreen(), focused: window.isFocused() });
