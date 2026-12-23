import { app } from "electron";
import { join } from "node:path";
import { osCipher } from "../platform/index.ts";
import { createSecretStore } from "../platform/secretStore.ts";
import { createFirmware } from "./firmware.ts";
import { createSetupPage } from "./page.ts";
import { createBoardSetup } from "./service.ts";
import type { BoardSetup, Progress } from "./types.ts";

export interface Setup extends BoardSetup {
  /** Called with each step of the job that is running, and null when it ends. Returns unsubscribe. */
  onProgress(listener: (progress: Progress | null) => void): () => void;
  /** The step a job is on now; null when nothing is running. */
  current(): Progress | null;
}

/** The packager's output: next to the app when installed, the site's copy in a checkout. */
const firmwareDir = (): string =>
  process.env["DISPLAY_HUB_FIRMWARE_DIR"]
  ?? (app.isPackaged ? join(process.resourcesPath, "firmware") : join(__dirname, "../../../web/public/firmware"));

/** Preparing boards over USB, in the running app. */
export function createSetup(origin: string, log: (message: string) => void): Setup {
  const dir = app.getPath("userData");
  const listeners = new Set<(progress: Progress | null) => void>();
  let current: Progress | null = null;
  const setup = createBoardSetup({
    dir: join(dir, "backups"),
    page: createSetupPage(`${origin}/setup.html`),
    firmware: createFirmware(firmwareDir()),
    secrets: createSecretStore(join(dir, "networks.json"), "WiFi passwords", osCipher, log, "refuse"),
    encrypted: osCipher.available,
    onProgress: (progress) => {
      current = progress;
      for (const listener of listeners) listener(progress);
    },
  });
  return {
    ...setup,
    current: () => current,
    onProgress(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
