import { BrowserWindow, ipcMain, session, type IpcMainInvokeEvent } from "electron";
import { join } from "node:path";
import { portId, portLabel } from "../serialLabel.ts";
import { SETUP_DONE, SETUP_JOB, SETUP_TELL } from "./channels.ts";
import { noBoard, otherBoard, type SetupPage } from "./service.ts";
import type { PageEvent, PageJob, PageReply, UsbPort } from "./types.ts";

const LOAD_MS = 15_000;
/** Web Serial only answers a click. This runs the page's own request as one. */
const REQUEST = "window.requestSetupPort()";

/**
 * A page nobody sees, made for one job and destroyed after it, which also closes its port. It is
 * the only page that may use a serial port, and main picks which. Every other permission is refused.
 */
export function createSetupPage(url: string): SetupPage {
  const ses = session.defaultSession;
  let window: BrowserWindow | null = null;
  let choose: ((ports: Electron.SerialPort[]) => string) | null = null;
  let abort: ((error: Error) => void) | null = null;

  const ours = (contents: Electron.WebContents | null): boolean => !!window && !window.isDestroyed() && contents === window.webContents;
  ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler((contents, permission) => permission === "serial" && ours(contents));
  ses.setDevicePermissionHandler((details) => details.deviceType === "serial" && window !== null && url.startsWith(`${details.origin.replace(/\/$/, "")}/`));
  ses.on("select-serial-port", (event, list, contents, callback) => {
    event.preventDefault();
    callback(ours(contents) && choose ? choose(list) : "");
  });

  /** Opens a page, does the work and always closes it. */
  const withPage = async <T>(work: (window: BrowserWindow) => Promise<T>): Promise<T> => {
    if (window) throw new Error("Another board is being set up. Wait for it to finish.");
    const page = new BrowserWindow({
      show: false,
      webPreferences: { preload: join(__dirname, "setupPreload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
    });
    window = page;
    const stopped = new Promise<never>((_resolve, reject) => { abort = reject; });
    stopped.catch(() => undefined);
    page.webContents.on("render-process-gone", (_event, details) => abort?.(new Error(`Board setup stopped: ${details.reason}`)));
    const timer = setTimeout(() => abort?.(new Error("Board setup could not start.")), LOAD_MS);
    try {
      await Promise.race([page.loadURL(url), stopped]);
      clearTimeout(timer);
      return await Promise.race([work(page), stopped]);
    } finally {
      clearTimeout(timer);
      window = null;
      choose = null;
      abort = null;
      if (!page.isDestroyed()) page.destroy();
    }
  };
  const request = (page: BrowserWindow): Promise<boolean> => page.webContents.executeJavaScript(REQUEST, true) as Promise<boolean>;

  return {
    ports: () => withPage(async (page) => {
      let found: UsbPort[] = [];
      choose = (list) => {
        // Built-in and Bluetooth ports are never a display.
        found = list.filter((p) => p.vendorId).map((p) => ({ name: p.portName, id: portId(p), label: portLabel(p) }));
        return "";
      };
      await request(page);
      return found;
    }),

    run: (port, job, tell) => withPage((page) => new Promise((resolve, reject) => {
      const mine = (event: IpcMainInvokeEvent): boolean => event.sender === page.webContents;
      ipcMain.handle(SETUP_TELL, async (event, value: PageEvent) => { if (mine(event)) await tell(value); });
      ipcMain.handle(SETUP_DONE, (event, reply: PageReply) => {
        if (!mine(event)) return;
        if (reply.ok) resolve(reply.value);
        else reject(new Error(reply.message));
      });
      page.once("closed", () => { ipcMain.removeHandler(SETUP_TELL); ipcMain.removeHandler(SETUP_DONE); });
      let swapped = false;
      choose = (list) => {
        const found = list.find((p) => p.vendorId && p.portName === port.name);
        swapped = !!found && portId(found) !== port.id;
        return found && !swapped ? found.portId : "";
      };
      request(page).then((granted) => {
        if (granted) page.webContents.send(SETUP_JOB, job satisfies PageJob);
        else reject(new Error(swapped ? otherBoard(port.name) : noBoard(port.name)));
      }, reject);
    })),

    stop: () => abort?.(new Error("Stopped.")),
  };
}
