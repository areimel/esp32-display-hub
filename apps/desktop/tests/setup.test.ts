import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFirmware } from "../electron/setup/firmware.ts";
import { encodeHandover } from "../electron/setup/handover.ts";
import { createBoardSetup, type SetupPage } from "../electron/setup/service.ts";
import type { NetworkChoice, PageJob } from "../electron/setup/types.ts";

const MB = 1024 * 1024;
const PORT = { name: "ttyACM0", id: "303a:1001:AA" };
const PASSWORD = "correct horse";
let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "setup-")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const SPIFFS = 2 * MB;

/** nvs at 0x9000 (0x5000 long), otadata, an app, and an unused data partition that ends at 4 MB. */
function table(spiffs = 2 * MB): Buffer {
  const rows = [[1, 2, 0x9000, 0x5000], [1, 0, 0xe000, 0x2000], [0, 0x10, 0x10000, SPIFFS - 0x10000]];
  if (spiffs) rows.push([1, 0x82, SPIFFS, spiffs]);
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

function bundle(change: { appOffset?: number; bootSize?: number; path?: string; spiffs?: number } = {}): void {
  const files: [string, number, Buffer][] = [
    ["bootloader.bin", 0x0, Buffer.alloc(change.bootSize ?? 100, 1)], ["partitions.bin", 0x8000, table(change.spiffs)],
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
  it("finds the sector for a WiFi network in the board's own partition table", async () => {
    const handover = async (change: Parameters<typeof bundle>[0] = {}) => {
      bundle(change);
      return (await createFirmware(dir).load("stick")).handover;
    };
    expect(await handover()).toBe(SPIFFS);
    expect(await handover({ spiffs: 0 })).toBeNull();
    expect(await handover({ spiffs: 0x800 })).toBeNull();
    expect(await handover({ appOffset: SPIFFS - 4096 })).toBeNull(); // 5000 bytes: into the sector
    expect(await handover({ appOffset: SPIFFS - 8192 })).toBe(SPIFFS);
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

describe("board setup service", () => {
  function service(run: SetupPage["run"], saved: Record<string, string> = {}, gone = () => false) {
    const page: SetupPage = { ports: async () => (gone() ? [] : [{ ...PORT, label: "Stick" }]), run, stop: vi.fn() };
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
    await expect(setup.flash({ port: PORT, board: "stick", backup: true, erase: false, network: null })).rejects.toThrow(/unplugged The backup is in .*ttyACM0-aabbccddeeff-.*\.bin$/);
  });
  it("stops a job that has not reached the page yet", async () => {
    bundle();
    const run = vi.fn();
    const { setup } = service(run);
    const job = setup.flash({ port: PORT, board: "stick", backup: false, erase: false, network: null });
    await setup.cancel();
    await expect(job).rejects.toThrow("Stopped");
    expect(run).not.toHaveBeenCalled();
  });
  it("checks names, passwords and ports before touching a board", async () => {
    const run = vi.fn();
    const { setup } = service(run);
    await expect(setup.saveNetwork("", PASSWORD)).rejects.toThrow("name");
    await expect(setup.saveNetwork("Home", "short")).rejects.toThrow("8 to 64");
    await expect(setup.saveNetwork("Ho\0me", PASSWORD)).rejects.toThrow("null character");
    await expect(setup.wifi({ port: { ...PORT, id: "303a:1001:BB" }, network: { ssid: "Home", password: "", remember: false } })).rejects.toThrow("different board");
    await expect(setup.wifi({ port: { name: "ttyUSB9", id: "x" }, network: { ssid: "Home", password: "", remember: false } })).rejects.toThrow("No board is connected");
    expect(run).not.toHaveBeenCalled();
  });

  const install = { port: PORT, board: "stick", backup: false, erase: false };
  const typed = { ssid: "Home", password: PASSWORD, remember: false };
  const flashed = { board: "Stick", version: "v1.2.3", backup: null };

  it("writes the network with the firmware, then waits for the board to join", async () => {
    bundle();
    const jobs: PageJob[] = [];
    const { setup, saved } = service(async (_port, j) => { jobs.push(j); return null; });
    const result = await setup.flash({ ...install, network: typed });
    expect(result).toEqual({ ...flashed, wifi: { network: "Home", joined: true } });
    expect(jobs.map((j) => j.type)).toEqual(["flash", "joined"]);
    const parts = jobs[0]!.type === "flash" ? jobs[0]!.parts : [];
    expect(parts).toHaveLength(4);
    expect(parts.at(-1)).toEqual({ offset: SPIFFS, data: encodeHandover("Home", PASSWORD) });
    expect(saved()).toEqual({});
    jobs.length = 0;
    expect(await setup.flash({ ...install, network: null })).toEqual({ ...flashed, wifi: null });
    expect(jobs.map((j) => j.type === "flash" && j.parts.length)).toEqual([3]);
  });
  it("remembers a network before the board is written", async () => {
    bundle();
    const { setup, saved } = service(async () => { throw new Error("unplugged"); });
    await expect(setup.flash({ ...install, network: { ...typed, remember: true } })).rejects.toThrow("unplugged");
    expect(saved()).toEqual({ Home: PASSWORD });
  });
  it.each<[string, Parameters<typeof bundle>[0], NetworkChoice]>([
    ["no saved network", {}, { saved: "Nowhere" }],
    ["8 to 64", {}, { ssid: "Home", password: "short", remember: true }],
    ["cannot take a WiFi network", { spiffs: 0 }, { ssid: "Home", password: PASSWORD, remember: true }],
  ])("leaves the board alone when: %s", async (message, change, network) => {
    bundle(change);
    const run = vi.fn();
    const { setup, saved } = service(run);
    await expect(setup.flash({ ...install, network })).rejects.toThrow(message);
    expect(run).not.toHaveBeenCalled();
    expect(saved()).toEqual({});
  });
  it("counts an install whose board does not join as done, and says why", async () => {
    bundle();
    const { setup } = service(async (_port, j, tell) => {
      if (j.type === "joined") throw new Error("The board did not get onto the network.");
      await tell({ type: "backup", mac: "aa:bb:cc:dd:ee:ff", data: new Uint8Array([1]) });
      return null;
    });
    const result = await setup.flash({ ...install, backup: true, network: typed });
    expect(result.backup).toMatch(/\.bin$/);
    expect(result.wifi).toEqual({ network: "Home", joined: false, message: "The board did not get onto the network." });
    expect(JSON.stringify(result)).not.toContain(PASSWORD);
  });
  it("says the same when the board does not come back", async () => {
    bundle();
    let gone = false;
    const { setup } = service(async () => { gone = true; return null; }, {}, () => gone);
    expect((await setup.flash({ ...install, network: typed })).wifi).toMatchObject({ joined: false, message: "No board is connected on ttyACM0." });
  });
  it("keeps the result when the check is cancelled", async () => {
    bundle();
    let stop: (error: Error) => void = () => {};
    const run = vi.fn((_port, j: PageJob) => (j.type === "joined" ? new Promise((_resolve, reject) => { stop = reject; }) : Promise.resolve(null)));
    const { setup } = service(run);
    const job = setup.flash({ ...install, network: typed });
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(2));
    await setup.cancel();
    stop(new Error("Stopped."));
    expect((await job).wifi).toEqual({ network: "Home", joined: false, message: "Stopped." });
  });
});
