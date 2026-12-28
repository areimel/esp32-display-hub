import { Hub } from "@display-hub/core";
import { starterLibrary } from "@display-hub/studio/render";
import { app, BrowserWindow, nativeTheme, type Tray } from "electron";
import { join, resolve } from "node:path";
import { createAppearance } from "./appearance.ts";
import { createCli } from "./cli/index.ts";
import { registerHubBridge } from "./ipc/bridge.ts";
import { registerCliBridge } from "./ipc/cliBridge.ts";
import { registerSetupBridge } from "./ipc/setupBridge.ts";
import { registerWindowBridge } from "./ipc/windowBridge.ts";
import { createLog } from "./log.ts";
import { setAppMenu } from "./menu.ts";
import { createPlatform } from "./platform/index.ts";
import { createQuit, quitAnyway } from "./quit.ts";
import { createRenderWindow } from "./renderWindow.ts";
import { registerScheme, secure } from "./security.ts";
import { createSetup } from "./setup/index.ts";
import { createTray } from "./tray.ts";
import { createStudioWindow } from "./window.ts";

// Before anything reads it: tests and second profiles keep their own library, tokens and lock.
const dataDir = process.env["DISPLAY_HUB_DATA_DIR"];
if (dataDir) app.setPath("userData", resolve(dataDir));
registerScheme();

let studio: BrowserWindow | null = null;
let tray: Tray | null = null;

function main(): void {
  const devUrl = app.isPackaged ? undefined : process.env["VITE_DEV_SERVER_URL"];
  const log = createLog();
  const { origin } = secure(devUrl);
  const current = () => (studio && !studio.isDestroyed() ? studio : null);
  // Both before any window: each takes the theme and the menu as they are when it is made.
  const appearance = createAppearance(join(app.getPath("userData"), "appearance.json"), nativeTheme);
  const control = { window: current, quit: () => app.quit(), packaged: app.isPackaged };
  setAppMenu(control);
  const unbridgeWindow = registerWindowBridge({ ...control, origin, appearance });

  const frames = createRenderWindow(`${origin}/frame.html`, log);
  const hub = new Hub(createPlatform(frames.render, log), { defaults: starterLibrary() });
  const unbridge = registerHubBridge(hub, current, origin);
  const setup = createSetup(origin, log);
  const unbridgeSetup = registerSetupBridge(setup, current, origin);

  const open = (): void => {
    const window = current();
    if (window) {
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
      return;
    }
    studio = createStudioWindow(`${origin}/index.html`, (event, closing) => {
      if (quit.quitting) return;
      // Displays keep playing from the tray; without one, a hidden window could never be found again.
      event.preventDefault();
      if (tray) closing.hide();
      else app.quit();
    });
    quit.watch(studio);
  };

  const cli = createCli({ dir: app.getPath("userData"), version: app.getVersion(), hub, setup, render: frames.render, open, log });
  const unbridgeCli = registerCliBridge({ cli, studio: current, origin, packaged: app.isPackaged, log });

  app.on("second-instance", open);
  app.on("activate", open);
  const quit = createQuit(current, async () => {
    unbridge();
    unbridgeSetup();
    unbridgeWindow();
    await unbridgeCli();
    await cli.stop();
    await setup.cancel();
    try {
      await hub.stop();
    } catch (error) {
      log(`Stopping failed: ${String(error)}`);
    }
    frames.close();
    tray?.destroy();
    app.exit(0);
  });
  app.on("before-quit", (event) => {
    const step = setup.current()?.step;
    if ((step === "writing" || step === "erasing") && !quitAnyway()) return event.preventDefault();
    quit.request(event);
  });
  // Quitting is decided above, never by the last window happening to close.
  app.on("window-all-closed", () => undefined);
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => app.quit());

  tray = createTray(open, () => app.quit());
  open();
  hub.start().catch((error: unknown) => log(`Starting failed: ${error instanceof Error ? error.message : String(error)}`));
}

if (app.requestSingleInstanceLock()) void app.whenReady().then(main);
else app.quit();
