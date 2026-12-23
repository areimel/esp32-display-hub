import type { PageEvent, PageJob } from "../../electron/setup/types.ts";

/** The part of esptool-js used here, so tests can stand in for a board. */
export interface Loader {
  chip: { CHIP_NAME: string };
  main(): Promise<string>;
  detectFlashSize(): Promise<string | undefined>;
  /** Null where the chip cannot tell (the first ESP32). */
  locked(): Promise<boolean | null>;
  readFlash(address: number, size: number, onPacket: (packet: Uint8Array, done: number, total: number) => void): Promise<Uint8Array>;
  eraseFlash(): Promise<unknown>;
  /** Writes and then compares what the board holds with what was sent. */
  write(parts: { address: number; data: Uint8Array }[], onProgress: (index: number, done: number, total: number) => void): Promise<void>;
  after(): Promise<void>;
}
type Tell = (event: PageEvent) => Promise<void>;
type FlashJob = Extract<PageJob, { type: "flash" }>;

const MB = 1024 * 1024;

/** "16MB" in bytes; 0 when it could not be read. */
export function flashBytes(size: string | undefined): number {
  const match = /^(\d+)(KB|MB)/.exec(size ?? "");
  return match ? Number(match[1]) * (match[2] === "MB" ? MB : 1024) : 0;
}

/** Reports at most once per percent: every message crosses two processes. */
function reporter(tell: Tell, step: "backup" | "writing") {
  let last = -1;
  return (done: number, total: number): void => {
    const percent = Math.floor((100 * done) / total);
    if (percent === last) return;
    last = percent;
    void tell({ type: "progress", progress: { step, done, total } });
  };
}

async function readAll(loader: Loader, size: number, tell: Tell): Promise<void> {
  const report = reporter(tell, "backup");
  report(0, size);
  const data = await loader.readFlash(0, size, (_packet, done) => report(done, size));
  if (data.length !== size) throw new Error("The board's contents could not be read completely.");
  await tell({ type: "backup", data });
}

async function connect(loader: Loader): Promise<number> {
  await loader.main();
  const size = flashBytes(await loader.detectFlashSize());
  if (!size) throw new Error("The size of the board's memory could not be read.");
  return size;
}

export async function backup(loader: Loader, tell: Tell): Promise<void> {
  await readAll(loader, await connect(loader), tell);
  await loader.after();
}

/** Every check comes before the first change to the board, and the backup is saved before it too. */
export async function flash(loader: Loader, job: FlashJob, tell: Tell): Promise<void> {
  const size = await connect(loader);
  const chip = loader.chip.CHIP_NAME;
  if (chip !== job.chip) throw new Error(`This firmware is for a board with an ${job.chip} chip, but the connected board has an ${chip}. Nothing was changed.`);
  if (size < job.needs) throw new Error(`This firmware needs ${job.needs / MB} MB of memory, but the board has ${size / MB} MB. Nothing was changed.`);
  if (await loader.locked()) throw new Error("The maker locked this board to its own firmware. Nothing was changed.");
  if (job.backup) await readAll(loader, size, tell);
  if (job.erase) {
    await tell({ type: "progress", progress: { step: "erasing", done: 0, total: 0 } });
    await loader.eraseFlash();
  }
  const total = job.parts.reduce((sum, part) => sum + part.data.length, 0);
  const before = job.parts.map((_, index) => job.parts.slice(0, index).reduce((sum, part) => sum + part.data.length, 0));
  const report = reporter(tell, "writing");
  await loader.write(
    job.parts.map(({ offset, data }) => ({ address: offset, data })),
    // esptool counts compressed bytes of one part; people want one bar for the whole job.
    (index, done, of) => report(Math.round(before[index]! + (job.parts[index]!.data.length * done) / of), total),
  );
  await tell({ type: "progress", progress: { step: "restarting", done: 0, total: 0 } });
  await loader.after();
}

/** What esptool-js reports, in words a person can act on. Our own messages pass through. */
export function flashMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (/failed to open|access denied|NetworkError|already open/i.test(text)) {
    return "The port could not be opened. Close serial monitors that may be using it. On Linux your user may need to be in the \"dialout\" group.";
  }
  if (/failed to connect|sync|no serial data|timeout|timed out/i.test(text)) {
    return "The board did not answer. Hold its BOOT button, press RESET, let go, and try again.";
  }
  if (/MD5/i.test(text)) return "The board does not hold what was sent. Try again with another cable or USB port.";
  return text;
}
