import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFirmware } from "../electron/setup/firmware.ts";
import { createBoardSetup, type SetupPage } from "../electron/setup/service.ts";
import type { PageEvent, PageJob } from "../electron/setup/types.ts";
import { restartBoard } from "../renderer/setup/esptool.ts";
import { backup, flash, flashBytes, isLocked, type Loader } from "../renderer/setup/flasher.ts";

const MB = 1024 * 1024;
const PORT = { name: "ttyACM0", id: "303a:1001:AA" };
const PASSWORD = "correct horse";
let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "setup-")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** nvs at 0x9000 (0x5000 long), otadata, and an app that ends at 4 MB. */
function table(): Buffer {
  const rows = [[1, 2, 0x9000, 0x5000], [1, 0, 0xe000, 0x2000], [0, 0x10, 0x10000, 4 * MB - 0x10000]];
  return Buffer.concat(rows.map(([type, subtype, offset, size]) => {
    const row = Buffer.alloc(32);
    row.writeUInt16LE(0x50aa, 0);
    row[2] = type!;
    row[3] = subtype!;
    row.writeUInt32LE(offset!, 4);
    row.writeUInt32LE(size!, 8);
    return row;
  }));
}

function bundle(change: { appOffset?: number; bootSize?: number; path?: string } = {}): void {
  const files: [string, number, Buffer][] = [
    ["bootloader.bin", 0x0, Buffer.alloc(change.bootSize ?? 100, 1)], ["partitions.bin", 0x8000, table()],
    ["firmware.bin", change.appOffset ?? 0x10000, Buffer.alloc(5000, 7)],
  ];
  mkdirSync(join(dir, "stick"), { recursive: true });
  const parts = files.map(([name, offset, data]) => {
    writeFileSync(join(dir, "stick", name), data);
    return { path: name === "firmware.bin" && change.path ? change.path : `stick/${name}`, offset, size: data.length, sha256: createHash("sha256").update(data).digest("hex") };
  });
  writeFileSync(join(dir, "index.json"), JSON.stringify({ schemaVersion: 3, version: "v1.2.3", boards: [{ id: "stick", label: "Stick", chip: "ESP32-S3", parts }] }));
}

describe("bundled firmware", () => {
  it("lists boards, or none when the app came without any", async () => {
    expect(await createFirmware(dir).boards()).toEqual([]);
    bundle();
    expect(await createFirmware(dir).boards()).toEqual([{ id: "stick", label: "Stick", chip: "ESP32-S3", version: "v1.2.3" }]);
    expect(await createFirmware(dir).load("stick")).toMatchObject({ needs: 4 * MB, chip: "ESP32-S3" });
    await expect(createFirmware(dir).load("x4")).rejects.toThrow("no firmware");
  });
  it("refuses damaged files, files elsewhere, and anything over the saved settings", async () => {
    bundle();
    writeFileSync(join(dir, "stick/firmware.bin"), Buffer.alloc(5000, 8));
    await expect(createFirmware(dir).load("stick")).rejects.toThrow("damaged");
    bundle({ path: "../secret" });
    await expect(createFirmware(dir).load("stick")).rejects.toThrow("cannot be read");
    bundle({ appOffset: 0xd000 });
    await expect(createFirmware(dir).load("stick")).rejects.toThrow("Refused");
    bundle({ bootSize: 0x9001 });
    await expect(createFirmware(dir).load("stick")).rejects.toThrow("Refused");
  });
});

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

describe("board setup service", () => {
  function service(run: SetupPage["run"], saved: Record<string, string> = {}) {
    const page: SetupPage = { ports: async () => [{ ...PORT, label: "Stick" }], run, stop: vi.fn() };
    const secrets = { load: async () => saved, save: vi.fn(async (next: Record<string, string>) => { saved = next; }) };
    const setup = createBoardSetup({ dir: join(dir, "backups"), page, firmware: createFirmware(dir), secrets, encrypted: () => true, onProgress: vi.fn(), returnMs: 0 });
    return { setup, secrets, saved: () => saved };
  }

  it("keeps a private backup", async () => {
    const { setup } = service(async (_port, _job, tell) => { await tell({ type: "backup", mac: "aa:bb:cc:dd:ee:ff", data: new Uint8Array([1, 2]) }); });
    const path = await setup.backup(PORT);
    expect([...readFileSync(path)]).toEqual([1, 2]);
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });
  it("does one board at a time, and recovers after a failure", async () => {
    let fail!: (error: Error) => void;
    const run = vi.fn(() => new Promise((_resolve, reject) => { fail = reject; }));
    const { setup } = service(run);
    const first = setup.backup(PORT);
    await expect(setup.backup(PORT)).rejects.toThrow("Another board");
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    fail(new Error("unplugged"));
    await expect(first).rejects.toThrow("unplugged");
    const again = setup.backup(PORT);
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(2));
    fail(new Error("again"));
    await expect(again).rejects.toThrow("again");
  });
  it("remembers a network only after the board joined, and never returns its password", async () => {
    let joins = false;
    const jobs: PageJob[] = [];
    const { setup, saved } = service(async (_port, j) => { jobs.push(j); if (!joins) throw new Error("could not join"); return { name: "Stick", url: null }; });
    const network = { ssid: "Home", password: PASSWORD, remember: true };
    await expect(setup.wifi({ port: PORT, network })).rejects.toThrow("could not join");
    expect(saved()).toEqual({});
    joins = true;
    await setup.wifi({ port: PORT, network });
    expect(await setup.networks()).toEqual({ names: ["Home"], encrypted: true });
    expect(JSON.stringify(await setup.wifi({ port: PORT, network: { saved: "Home" } }))).not.toContain(PASSWORD);
    expect(jobs.at(-1)).toEqual({ type: "wifi", ssid: "Home", password: PASSWORD });
    await setup.forgetNetwork("Home");
    await expect(setup.wifi({ port: PORT, network: { saved: "Home" } })).rejects.toThrow("no saved network");
  });
  it("says where the backup is when flashing then fails", async () => {
    bundle();
    const { setup } = service(async (_port, _job, tell) => { await tell({ type: "backup", mac: "aa:bb:cc:dd:ee:ff", data: new Uint8Array([1]) }); throw new Error("unplugged"); });
    await expect(setup.flash({ port: PORT, board: "stick", backup: true, erase: false })).rejects.toThrow(/unplugged The backup is in .*ttyACM0-aabbccddeeff-.*\.bin$/);
  });
  it("stops a job that has not reached the page yet", async () => {
    bundle();
    const run = vi.fn();
    const { setup } = service(run);
    const job = setup.flash({ port: PORT, board: "stick", backup: false, erase: false });
    await setup.cancel();
    await expect(job).rejects.toThrow("Stopped");
    expect(run).not.toHaveBeenCalled();
  });
  it("checks names, passwords and ports before touching a board", async () => {
    const run = vi.fn();
    const { setup } = service(run);
    await expect(setup.saveNetwork("", PASSWORD)).rejects.toThrow("name");
    await expect(setup.saveNetwork("Home", "short")).rejects.toThrow("8 to 64");
    await expect(setup.wifi({ port: { ...PORT, id: "303a:1001:BB" }, network: { ssid: "Home", password: "", remember: false } })).rejects.toThrow("different board");
    await expect(setup.wifi({ port: { name: "ttyUSB9", id: "x" }, network: { ssid: "Home", password: "", remember: false } })).rejects.toThrow("No board is connected");
    expect(run).not.toHaveBeenCalled();
  });
});
