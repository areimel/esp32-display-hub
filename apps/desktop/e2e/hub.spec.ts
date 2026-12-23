// The built app against three virtual displays on loopback: pairing, playlists, buttons, restart.
import { presets, toPng, VirtualDisplay, type PresetName } from "@display-hub/simulator";
import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { goTo, invoke, launch, pairByAddress, SHOTS, shot, tile, type Running } from "./app.ts";

interface Unit { preset: PresetName; name: string; code: string; playlist: string; screens: string[] }

const units: Unit[] = [
  { preset: "cyd", name: "Kitchen", code: "111111", playlist: "Clocks", screens: ["Digital clock", "Analog clock"] },
  { preset: "nmtv", name: "Desk cube", code: "222222", playlist: "Morning", screens: ["Morning", "Weather"] },
  { preset: "x4", name: "E-ink", code: "333333", playlist: "Hallway", screens: ["Word clock", "Desk"] },
];

let dataDir: string;
let running: Running | null = null;
const displays = new Map<string, VirtualDisplay>();
const faults: string[] = [];

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  dataDir = mkdtempSync(join(tmpdir(), "display-hub-e2e-"));
  for (const [i, unit] of units.entries()) {
    const { model, panel, buttons, battery } = presets[unit.preset];
    const display = new VirtualDisplay({
      id: `02d15be2e00${i}`, model, panel, buttons, battery, port: 0, host: "127.0.0.1", code: unit.code, advertise: false,
    });
    display.on("fault", (message) => faults.push(`${unit.name}: ${message}`));
    await display.start();
    displays.set(unit.name, display);
  }
});

test.afterAll(async () => {
  await running?.app.close().catch(() => undefined);
  await Promise.all([...displays.values()].map((d) => d.stop()));
  rmSync(dataDir, { recursive: true, force: true });
});

const display = (unit: Unit) => displays.get(unit.name)!;
const picture = (unit: Unit) => toPng(display(unit).snapshot());
const save = (unit: Unit, step: string) => writeFileSync(join(SHOTS, `frame-${unit.preset}-${step}.png`), picture(unit));
const framesAbove = (unit: Unit, count: number) => expect.poll(() => display(unit).state.frames).toBeGreaterThan(count);

/** The UI names the screen, and the display has a complete frame that has stopped changing. */
async function showing(page: Page, unit: Unit, screen: string): Promise<void> {
  await expect(tile(page, unit.name)).toContainText(`Online, showing ${screen}`);
  let last = -1;
  await expect.poll(() => {
    const now = display(unit).state.frames;
    const settled = now > 0 && now === last;
    last = now;
    return settled;
  }, { intervals: [1000] }).toBe(true);
}

test("pairs three displays, plays their playlists, follows buttons and reconnects", async () => {
  running = await launch(dataDir);
  let { page } = running;
  await expect(page.getByText("No displays yet")).toBeVisible();

  await invoke(page, "savePlaylist", {
    id: "hallway", name: "Hallway",
    items: ["word-clock", "desk"].map((screenId) => ({ id: `hallway-${screenId}`, screenId, seconds: 600 })),
  });
  for (const unit of units) await pairByAddress(page, { port: display(unit).port, ...unit });

  for (const unit of units) {
    await showing(page, unit, unit.screens[0]!);
    expect(display(unit).state).toMatchObject({ paired: true, connected: true, lastFault: null });
    save(unit, "1");
  }
  await shot(page, "devices-three-paired");

  // A button press on the display steps its own playlist and nobody else's.
  for (const unit of units) {
    const before = picture(unit);
    const count = display(unit).state.frames;
    expect(display(unit).press(0, "single")).toBe(true);
    await framesAbove(unit, count);
    await showing(page, unit, unit.screens[1]!);
    expect(picture(unit).equals(before)).toBe(false);
    save(unit, "2");
  }
  await shot(page, "devices-after-buttons");

  for (const name of ["Screens", "Playlists", "Settings"] as const) {
    await goTo(page, name);
    await page.waitForTimeout(500);
    await shot(page, `page-${name.toLowerCase()}`);
  }
  await goTo(page, "Devices");

  // Ports are only listed. Nothing is chosen, so no port is ever opened.
  await page.getByRole("button", { name: "Choose USB port" }).click();
  await expect(page.getByRole("button", { name: "Refresh ports" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Only set up WiFi" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Install Display Hub on it" })).toBeDisabled();
  await page.getByRole("region", { name: "Board setup over USB" }).getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Choose USB port" })).toBeVisible();

  expect(running.problems).toEqual([]);
  const tokens = readFileSync(join(dataDir, "tokens.json"), "utf8");
  expect(statSync(join(dataDir, "tokens.json")).mode & 0o777).toBe(0o600);
  const counts = units.map((unit) => display(unit).state.frames);
  const keys = units.map((unit) => display(unit).token);

  await running.app.close();
  for (const unit of units) await expect.poll(() => display(unit).state.connected).toBe(false);
  running = await launch(dataDir);
  page = running.page;

  for (const [i, unit] of units.entries()) {
    await framesAbove(unit, counts[i]!);
    // Playlists start from their first item again; the assignment survived.
    await showing(page, unit, unit.screens[0]!);
    expect(display(unit).token).toBe(keys[i]);
    save(unit, "3-after-restart");
  }
  await shot(page, "devices-after-restart");
  expect(readFileSync(join(dataDir, "tokens.json"), "utf8")).toBe(tokens);
  expect(faults).toEqual([]);
  expect(running.problems).toEqual([]);
  // The log is only written when something went wrong or needed a warning.
  const logPath = join(dataDir, "hub.log");
  const log = existsSync(logPath) ? readFileSync(logPath, "utf8") : "";
  writeFileSync(join(SHOTS, "hub.log"), log);
  expect(log).not.toContain("stopped");

  // The hidden drawing page is replaced if it crashes.
  await running.app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith("frame.html"))!.webContents.forcefullyCrashRenderer();
  });
  const [kitchen] = units;
  const count = display(kitchen!).state.frames;
  display(kitchen!).press(0, "single");
  await framesAbove(kitchen!, count);
  await showing(page, kitchen!, kitchen!.screens[1]!);
});
