import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { writeAtomic } from "../platform/files.ts";
import type { createFirmware } from "./firmware.ts";
import { encodeHandover } from "./handover.ts";
import type { BoardSetup, InstalledWifi, NetworkChoice, PageEvent, PageJob, PortRef, Progress, UsbPort, WifiResult } from "./types.ts";

/** The hidden page: opens one port, does one job and is gone. */
export interface SetupPage {
  ports(): Promise<UsbPort[]>;
  /** `tell` is awaited by the page, so a backup is on disk before anything is written. */
  run(port: PortRef, job: PageJob, tell: (event: PageEvent) => Promise<void>): Promise<unknown>;
  stop(): void;
}

interface Options {
  /** Where backups go. */
  dir: string;
  page: SetupPage;
  firmware: ReturnType<typeof createFirmware>;
  secrets: { load(): Promise<Record<string, string>>; save(secrets: Record<string, string>): Promise<void> };
  encrypted: () => boolean;
  onProgress: (progress: Progress | null) => void;
  now?: () => Date;
  /** How long to wait for a board to come back after it restarts. */
  returnMs?: number;
}

const BUSY = "Another board is being set up. Wait for it to finish.";
const STOPPED = "Stopped.";
export const noBoard = (port: string): string => `No board is connected on ${port}.`;
export const otherBoard = (port: string): string => `A different board is on ${port} now. Nothing was done to it. Choose the port again.`;
const encoder = new TextEncoder();
const bytes = (text: string): number => encoder.encode(text).length;

/** The limits of WiFi itself, checked before a board is involved. */
function checkNetwork(ssid: string, password: string): void {
  if (!ssid || bytes(ssid) > 32) throw new Error("A network name is 1 to 32 characters, fewer with accents or emoji.");
  if (`${ssid}${password}`.includes("\0")) throw new Error("A network name or password cannot contain a null character.");
  if (password && (bytes(password) < 8 || bytes(password) > 64)) throw new Error("A WiFi password is 8 to 64 characters, or empty for an open network.");
}

export function createBoardSetup({ dir, page, firmware, secrets, encrypted, onProgress, now = () => new Date(), returnMs = 15_000 }: Options): BoardSetup {
  let busy = false;
  let stopped = false;
  let listing: Promise<UsbPort[]> | null = null;

  /** There is one hidden page: callers share a listing, and a job waits for one to end. */
  const listPorts = (): Promise<UsbPort[]> => (listing ??= page.ports().finally(() => { listing = null; }));

  /** One board at a time: two jobs could otherwise be given the same port. */
  const alone = async <T>(work: () => Promise<T>): Promise<T> => {
    if (busy) throw new Error(BUSY);
    busy = true;
    stopped = false;
    try {
      await listing?.catch(() => undefined);
      return await work();
    } finally {
      busy = false;
      onProgress(null);
    }
  };

  const store = async (port: PortRef, mac: string, data: Uint8Array): Promise<string> => {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const stamp = now().toISOString().replace("Z", "").replace(/[:T.]/g, "-");
    const path = join(dir, `${port.name}-${mac.replace(/[^0-9a-f]/gi, "")}-${stamp}.bin`);
    // Whole and on the disk before the board is written. Private: it can hold WiFi details.
    await writeAtomic(path, data, 0o600);
    return path;
  };

  /** Runs a job, keeping the backup it sends, if any. */
  const run = async (port: PortRef, job: PageJob): Promise<{ value: unknown; backup: string | null }> => {
    // Stopped while there was no page to stop: loading firmware, or waiting for the board.
    if (stopped) throw new Error(STOPPED);
    let backup: string | null = null;
    onProgress({ step: "connecting", done: 0, total: 0 });
    try {
      const value = await page.run(port, job, async (event) => {
        if (event.type === "progress") onProgress(event.progress);
        else backup = await store(port, event.mac, event.data);
      });
      return { value, backup };
    } catch (error) {
      // The backup matters most when flashing failed.
      if (!backup) throw error;
      throw new Error(`${error instanceof Error ? error.message : String(error)} The backup is in ${backup}`);
    }
  };

  /** A board with built-in USB disappears for a moment when it restarts. */
  const back = async (port: PortRef): Promise<void> => {
    const until = Date.now() + returnMs;
    for (;;) {
      const found = (await listPorts()).find((p) => p.name === port.name);
      if (found?.id === port.id) return;
      if (stopped) throw new Error(STOPPED);
      if (Date.now() >= until) throw new Error(found ? otherBoard(port.name) : noBoard(port.name));
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  };

  const credentials = async (network: NetworkChoice): Promise<{ ssid: string; password: string }> => {
    if (!("saved" in network)) return network;
    const password = (await secrets.load())[network.saved];
    if (password === undefined) throw new Error(`There is no saved network called "${network.saved}".`);
    return { ssid: network.saved, password };
  };

  const saveNetwork = async (ssid: string, password: string): Promise<void> => {
    checkNetwork(ssid, password);
    await secrets.save({ ...(await secrets.load()), [ssid]: password });
  };

  /** Whether a board that was just given a network got onto it. The install has worked either way. */
  const joined = async (port: PortRef, network: string): Promise<InstalledWifi> => {
    try {
      await back(port);
      await run(port, { type: "joined" });
      return { network, joined: true };
    } catch (error) {
      return { network, joined: false, message: error instanceof Error ? error.message : String(error) };
    }
  };

  return {
    ports: async () => {
      if (busy) throw new Error(BUSY);
      return listPorts();
    },
    boards: () => firmware.boards(),
    backup: (port) => alone(async () => {
      const { backup } = await run(port, { type: "backup" });
      if (!backup) throw new Error("The board's contents could not be read.");
      return backup;
    }),
    flash: ({ port, board, backup, erase, network }) => alone(async () => {
      const { chip, needs, parts, label, version, handover } = await firmware.load(board);
      // Everything about the network is settled before the board is touched.
      let ssid: string | null = null;
      const extra: typeof parts = [];
      if (network) {
        const given = await credentials(network);
        checkNetwork(given.ssid, given.password);
        if (handover === null) throw new Error(`The firmware for ${label} cannot take a WiFi network. Nothing was changed. Flash without one.`);
        if ("remember" in network && network.remember) await saveNetwork(given.ssid, given.password);
        ssid = given.ssid;
        extra.push({ offset: handover, data: encodeHandover(given.ssid, given.password) });
      }
      const result = await run(port, { type: "flash", chip, needs, parts: [...parts, ...extra], erase, backup });
      return { board: label, version, backup: result.backup, wifi: ssid === null ? null : await joined(port, ssid) };
    }),
    wifi: ({ port, network }) => alone(async () => {
      const { ssid, password } = await credentials(network);
      checkNetwork(ssid, password);
      // Found out now, not after the board has joined.
      if ("remember" in network && network.remember) await secrets.load();
      await back(port);
      const { value } = await run(port, { type: "wifi", ssid, password });
      if ("remember" in network && network.remember) await saveNetwork(ssid, password);
      return value as WifiResult;
    }),
    async cancel() {
      if (!busy) return;
      stopped = true;
      page.stop();
    },
    networks: async () => ({ names: Object.keys(await secrets.load()).sort((a, b) => a.localeCompare(b)), encrypted: encrypted() }),
    saveNetwork,
    async forgetNetwork(ssid) {
      const { [ssid]: gone, ...rest } = await secrets.load();
      if (gone === undefined) throw new Error(`There is no saved network called "${ssid}".`);
      await secrets.save(rest);
    },
  };
}
