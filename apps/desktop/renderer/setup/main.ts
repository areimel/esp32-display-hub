// The hidden setup page: does one job on the port main gave it. Main destroys the page afterwards.
import type { PageJob } from "../../electron/setup/types.ts";
import { improvMessage } from "../improvText.ts";
import { createLoader } from "./esptool.ts";
import { backup, flash, flashMessage } from "./flasher.ts";
import { joinWifi, NOT_JOINED, waitForNetwork } from "./wifi.ts";

const CLOSE_MS = 3000;
const { setupHost } = window;
let port: SerialPort | null = null;

// Main calls this as if it were a click, and answers the request itself.
window.requestSetupPort = async () => {
  port = await navigator.serial.requestPort().catch(() => null);
  return port !== null;
};

async function onBoard(serial: SerialPort, job: Extract<PageJob, { type: "backup" | "flash" }>): Promise<void> {
  const { loader, close } = createLoader(serial);
  let restarting = false;
  const unplugged = new Promise<never>((_resolve, reject) => {
    // Restarting makes a board with built-in USB leave too: that is not a failure.
    serial.addEventListener("disconnect", () => { if (!restarting) reject(new Error("The board was unplugged. Plug it in and flash it again.")); });
  });
  const tell: typeof setupHost.tell = (event) => {
    if (event.type === "progress" && event.progress.step === "restarting") restarting = true;
    return setupHost.tell(event);
  };
  const work = job.type === "backup" ? backup(loader, tell) : flash(loader, job, tell);
  try {
    await Promise.race([work, unplugged]);
  } finally {
    // A port that has gone may never finish closing. Destroying the page closes it anyway.
    await Promise.race([close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, CLOSE_MS))]);
  }
}

/** The work of a job, and the words for what can go wrong with it. */
function start(serial: SerialPort, job: PageJob): [Promise<unknown>, (error: unknown) => string] {
  switch (job.type) {
    case "wifi":
      return [joinWifi(serial, job.ssid, job.password), improvMessage];
    case "joined":
      void setupHost.tell({ type: "progress", progress: { step: "wifi", done: 0, total: 0 } });
      return [waitForNetwork(serial), (error) => (error instanceof Error && error.message === NOT_JOINED ? NOT_JOINED : improvMessage(error))];
    default:
      return [onBoard(serial, job), flashMessage];
  }
}

setupHost.onJob((job) => {
  if (!port) return void setupHost.done({ ok: false, message: "No port was opened." });
  const [work, words] = start(port, job);
  work.then(
    (value) => setupHost.done({ ok: true, value }),
    (error: unknown) => setupHost.done({ ok: false, message: words(error) }),
  ).catch(() => undefined);
});
