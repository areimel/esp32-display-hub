import { dialog, type BrowserWindow } from "electron";

/**
 * Quits in two steps: close the studio first, so a page with an unsaved draft can object, then
 * shut everything down. Without this, leaving through app.exit would drop the draft unasked.
 */
export function createQuit(studio: () => BrowserWindow | null, finish: () => void) {
  let quitting = false;
  let done = false;
  const end = (): void => {
    if (done) return;
    done = true;
    finish();
  };

  return {
    /** True while the studio is being closed for good: close no longer means "hide". */
    get quitting() {
      return quitting;
    },
    request(event: Electron.Event): void {
      event.preventDefault();
      if (quitting) return;
      quitting = true;
      const window = studio();
      if (!window) return end();
      window.once("closed", end);
      window.close();
    },
    watch(window: BrowserWindow): void {
      window.on("unresponsive", () => { if (quitting) window.destroy(); });
      window.webContents.on("will-prevent-unload", (event) => {
        // Anything else that unloads the page (a reload) stays refused, which keeps the draft.
        if (!quitting) return;
        window.show(); // it may be hidden in the tray
        const choice = dialog.showMessageBoxSync(window, {
          type: "warning",
          message: "Quit without saving?",
          detail: "The screen you are editing has unsaved changes.",
          buttons: ["Quit without saving", "Cancel"],
          defaultId: 1,
          cancelId: 1,
        });
        if (choice === 0) return event.preventDefault(); // lets the page unload
        quitting = false;
        window.removeListener("closed", end);
      });
    },
  };
}

/** A board left half written does not start until it is flashed again. */
export function quitAnyway(): boolean {
  return dialog.showMessageBoxSync({
    type: "warning",
    message: "Quit while a board is being flashed?",
    detail: "The board will not start until it is flashed again.",
    buttons: ["Quit anyway", "Keep flashing"],
    defaultId: 1,
    cancelId: 1,
  }) === 0;
}
