import { Menu, Tray } from "electron";
import { execFileSync } from "node:child_process";
import { trayIcon } from "./icons.ts";

/**
 * Linux creates a Tray even where nothing shows it (GNOME without an indicator extension), which
 * would leave a hidden app with no way back. Ask the session bus whether anything is listening.
 */
function trayHostPresent(): boolean {
  const override = process.env["DISPLAY_HUB_TRAY"];
  if (override) return override !== "0";
  if (process.platform !== "linux") return true;
  try {
    const out = execFileSync("gdbus", [
      "call", "--session", "--dest", "org.freedesktop.DBus", "--object-path", "/org/freedesktop/DBus",
      "--method", "org.freedesktop.DBus.NameHasOwner", "org.kde.StatusNotifierWatcher",
    ], { encoding: "utf8", timeout: 2000 });
    return out.includes("true");
  } catch {
    return false;
  }
}

/** Null when there is no usable tray: closing the window then quits. */
export function createTray(open: () => void, quit: () => void): Tray | null {
  if (!trayHostPresent()) return null;
  try {
    const tray = new Tray(trayIcon());
    tray.setToolTip("Display Hub");
    tray.setContextMenu(Menu.buildFromTemplate([{ label: "Open", click: open }, { label: "Quit", click: quit }]));
    tray.on("click", open);
    return tray;
  } catch {
    return null;
  }
}
