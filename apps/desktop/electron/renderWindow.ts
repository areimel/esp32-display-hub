import type { RenderFrame, RenderJob } from "@display-hub/core";
import { BrowserWindow, ipcMain, type IpcMainEvent } from "electron";
import { join } from "node:path";
import { FRAME_DONE, FRAME_JOB, FRAME_READY } from "./ipc/channels.ts";
import { createRenderQueue, type RenderReply } from "./renderQueue.ts";

/**
 * The studio's canvas renderer in a window nobody sees, so frames are drawn by the same code as
 * the previews. It exists only while needed and is replaced when it crashes or hangs.
 */
export function createRenderWindow(url: string, log: (message: string) => void) {
  let window: BrowserWindow | null = null;
  let ready = false;
  let closed = false;
  let waiting: [number, RenderJob][] = [];

  const discard = (): void => {
    const old = window;
    window = null;
    ready = false;
    waiting = [];
    if (old && !old.isDestroyed()) old.destroy();
  };
  const lost = (reason: string): void => {
    log(`The drawing page stopped: ${reason}`);
    discard();
    queue.retry();
  };

  const start = (): void => {
    const next = new BrowserWindow({
      show: false,
      webPreferences: {
        preload: join(__dirname, "framePreload.cjs"),
        contextIsolation: true, nodeIntegration: false, sandbox: true,
        backgroundThrottling: false,
      },
    });
    window = next;
    next.webContents.on("render-process-gone", (_event, details) => { if (window === next) lost(details.reason); });
    next.webContents.on("did-fail-load", (_event, _code, description) => { if (window === next) lost(description); });
    next.loadURL(url).catch(() => undefined); // reported by did-fail-load
  };

  const queue = createRenderQueue({
    send(id, job) {
      if (closed) return queue.failAll("The app is closing.");
      // A crash can be known to the page before its event arrives.
      if (window?.webContents.isCrashed()) discard();
      if (!window) start();
      if (ready) window?.webContents.send(FRAME_JOB, id, job);
      else waiting.push([id, job]);
    },
    reset: discard,
  });

  const ours = (event: IpcMainEvent): boolean => !!window && event.sender === window.webContents;
  ipcMain.on(FRAME_READY, (event) => {
    if (!ours(event)) return;
    ready = true;
    for (const [id, job] of waiting.splice(0)) window?.webContents.send(FRAME_JOB, id, job);
  });
  ipcMain.on(FRAME_DONE, (event, reply: RenderReply) => { if (ours(event)) queue.reply(reply); });

  const render: RenderFrame = (job) => queue.render(job);
  return {
    render,
    close(): void {
      closed = true;
      discard();
      queue.failAll("The app is closing.");
    },
  };
}
