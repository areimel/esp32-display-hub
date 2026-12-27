import { describe, expect, it } from "vitest";
import type { PageEvent, PageJob } from "../electron/setup/types.ts";
import { restartBoard } from "../renderer/setup/esptool.ts";
import { backup, flash, flashBytes, isLocked, type Loader } from "../renderer/setup/flasher.ts";

const MB = 1024 * 1024;

function fakeBoard(change: Partial<Loader> = {}) {
  const calls: string[] = [];
  const written: { address: number; data: Uint8Array }[] = [];
  const loader: Loader = {
    chip: { CHIP_NAME: "ESP32-S3" },
    main: async () => "ESP32-S3",
    detectFlashSize: async () => "16MB",
    locked: async () => false,
    mac: async () => "aa:bb:cc:dd:ee:ff",
    holds: async () => true,
    readFlash: async (_address, size, onPacket) => { calls.push("read"); onPacket(new Uint8Array(1), size, size); return new Uint8Array(size); },
    eraseFlash: async () => { calls.push("erase"); },
    write: async (parts, onProgress) => { calls.push("write"); written.push(...parts); parts.forEach((_, i) => { onProgress(i, 0, 10); onProgress(i, 10, 10); }); },
    after: async () => { calls.push("restart"); },
    ...change,
  };
  return { loader, calls, written };
}
const job: Extract<PageJob, { type: "flash" }> = {
  type: "flash", chip: "ESP32-S3", needs: 4 * MB, erase: false, backup: true,
  parts: [{ offset: 0, data: new Uint8Array(100) }, { offset: 0x10000, data: new Uint8Array(300) }],
};

describe("flashing", () => {
  it("backs up, writes only the parts, and restarts", async () => {
    const board = fakeBoard();
    const events: PageEvent[] = [];
    await flash(board.loader, job, async (event) => { events.push(event); if (event.type === "backup") board.calls.push("saved"); });
    expect(board.calls).toEqual(["read", "saved", "write", "restart"]);
    expect(board.written.map((p) => p.address)).toEqual([0, 0x10000]);
    const writing = events.flatMap((e) => (e.type === "progress" && e.progress.step === "writing" ? [e.progress.done] : []));
    expect(writing).toEqual([0, 100, 400]);
  });
  it("erases only when asked", async () => {
    const board = fakeBoard();
    await flash(board.loader, { ...job, erase: true, backup: false }, async () => undefined);
    expect(board.calls).toEqual(["erase", "write", "restart"]);
  });
  it.each<[string, Partial<Loader>]>([
    ["ESP32-S3 chip", { chip: { CHIP_NAME: "ESP32" } }],
    ["needs 4 MB", { detectFlashSize: async () => "2MB" }],
    ["could not be read", { detectFlashSize: async () => undefined }],
    ["locked", { locked: async () => true }],
  ])("changes nothing when: %s", async (message, change) => {
    const board = fakeBoard(change);
    await expect(flash(board.loader, job, async () => undefined)).rejects.toThrow(message);
    expect(board.calls).toEqual([]);
  });
  it("writes nothing when the backup fails or cannot be saved", async () => {
    const lost = fakeBoard({ readFlash: async () => { throw new Error("unplugged"); } });
    await expect(flash(lost.loader, job, async () => undefined)).rejects.toThrow("unplugged");
    const full = fakeBoard();
    await expect(flash(full.loader, job, async (e) => { if (e.type === "backup") throw new Error("disk full"); })).rejects.toThrow("disk full");
    const garbled = fakeBoard({ holds: async () => false });
    await expect(flash(garbled.loader, job, async () => undefined)).rejects.toThrow("does not match");
    expect([...lost.calls, ...full.calls, ...garbled.calls]).toEqual(["read", "read"]);
  });
  it("counts a board that leaves while restarting as done, and says it is restarting first", async () => {
    const steps: string[] = [];
    const { loader } = fakeBoard({ after: async () => { steps.push("after"); throw new Error("device lost"); } });
    const tell = async (event: PageEvent) => { if (event.type === "progress" && event.progress.step === "restarting") steps.push("told"); };
    await flash(loader, job, tell);
    await backup(loader, tell);
    expect(steps).toEqual(["told", "after", "told", "after"]);
  });
  it("restarts by holding reset, never the boot pin", async () => {
    const lines: string[] = [];
    await restartBoard({ setDTR: async (on) => void lines.push(`DTR ${on}`), setRTS: async (on) => void lines.push(`RTS ${on}`) });
    expect(lines).toEqual(["DTR false", "RTS true", "RTS false"]);
  });
  it("reads the locks burned into each chip", async () => {
    const chip = (registers: Record<number, number>) => async (register: number) => registers[register] ?? 0;
    expect(await isLocked("ESP32", chip({}))).toBe(false);
    expect(await isLocked("ESP32", chip({ 0x3ff5a018: 1 << 4 }))).toBe(true);
    expect(await isLocked("ESP32", chip({ 0x3ff5a000: 1 << 20 }))).toBe(true);
    expect(await isLocked("ESP32", chip({ 0x3ff5a000: 0b11 << 20 }))).toBe(false); // turned off again
    expect(await isLocked("ESP32-S3", chip({ 0x60007038: 1 << 20 }))).toBe(true);
    expect(await isLocked("ESP32-S3", chip({ 0x60007034: 0b111 << 18 }))).toBe(true);
    await expect(isLocked("ESP32-C3", chip({}))).rejects.toThrow("cannot check");
  });
  it("reads sizes", () => {
    expect([flashBytes("16MB"), flashBytes("512KB"), flashBytes(undefined)]).toEqual([16 * MB, 512 * 1024, 0]);
  });
});
