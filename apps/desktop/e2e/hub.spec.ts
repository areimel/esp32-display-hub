// The built app against three virtual displays on loopback: pairing, playlists, buttons, restart.
import type { Library } from "@display-hub/core";
import { presets, toPng, VirtualDisplay, type PresetName } from "@display-hub/simulator";
import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { goTo, launch, pairByAddress, SHOTS, shot, tile, type Running } from "./app.ts";

interface Unit { preset: PresetName; name: string; code: string; playlist: string; pages: number }

const units: Unit[] = [
  { preset: "cyd", name: "Kitchen", code: "111111", playlist: "Clocks", pages: 7 },
  { preset: "nmtv", name: "Desk cube", code: "222222", playlist: "Morning", pages: 3 },
  { preset: "x4", name: "E-ink", code: "333333", playlist: "Hallway", pages: 2 },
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

const showingOn = (page: Page, unit: Unit) => tile(page, unit.name).getByRole("combobox", { name: `Showing on ${unit.name}` });

/** The display has a complete frame that has stopped changing. */
async function settled(unit: Unit): Promise<void> {
  let last = -1;
  await expect.poll(() => {
    const now = display(unit).state.frames;
    const same = now > 0 && now === last;
    last = now;
    return same;
  }, { intervals: [1000] }).toBe(true);
}

/** The card names the playlist and the page it is on, and the display has that picture. */
async function showing(page: Page, unit: Unit, position: number): Promise<void> {
  await expect(tile(page, unit.name)).toContainText("Online");
  await expect(showingOn(page, unit)).toHaveText(unit.playlist);
  await expect(tile(page, unit.name)).toContainText(`${position} of ${unit.pages}`);
  await settled(unit);
}

/** A full page of the word clock, then two columns with a clock and, in light colours, the weather. */
async function buildHallway(page: Page): Promise<void> {
  await goTo(page, "Playlists");
  await page.getByRole("button", { name: "New playlist" }).first().click();
  const name = page.getByRole("textbox", { name: "Playlist name" });
  await expect(name).toHaveValue("New playlist");
  await name.fill("Hallway");
  await name.press("Enter");
  const fill = async (widget: string) => {
    await page.getByRole("button", { name: / cell: empty$/ }).first().click();
    await page.getByRole("button", { name: "Choose a widget" }).click();
    await page.getByRole("dialog").getByRole("button", { name: `Choose ${widget}`, exact: true }).click();
    await expect(page.getByRole("button", { name: new RegExp(` cell: ${widget}$`) })).toBeVisible();
  };
  await page.getByRole("button", { name: "Add page" }).click();
  await fill("Word clock");
  await page.getByRole("button", { name: "Add page" }).click();
  await page.getByRole("button", { name: "Two columns" }).click();
  await fill("Digital clock");
  await fill("Weather");
  // The weather's cell is still the selected one.
  const light = page.getByRole("radio", { name: "Light" });
  await light.click();
  await expect(light).toBeChecked();
  // Long enough that no page turns by itself during the test.
  for (const label of ["page 1, Word clock", "page 2, 2 widgets"]) {
    await page.getByRole("combobox", { name: `Time shown for ${label}` }).click();
    await page.getByRole("option", { name: "5 min", exact: true }).click();
  }
  await shot(page, "playlist-hallway");
  await expect.poll(async () => {
    const reply = await page.evaluate(() => window.displayHub.invoke("getState", []));
    const { library } = (reply as { value: { library: Library } }).value;
    return library.playlists.find((p) => p.name === "Hallway")?.pages.map(({ layout, seconds, cells }) => ({ layout, seconds, cells }));
  }).toEqual([
    { layout: "full", seconds: 300, cells: [{ widgetId: "word-clock", theme: "dark" }] },
    { layout: "columns", seconds: 300, cells: [{ widgetId: "digital-clock", theme: "dark" }, { widgetId: "weather", theme: "light" }] },
  ]);
  await goTo(page, "Devices");
}

test("pairs three displays, plays their playlists, follows buttons and reconnects", async () => {
  running = await launch(dataDir);
  let { page } = running;
  await expect(page.getByText("No displays yet")).toBeVisible();

  await buildHallway(page);
  for (const unit of units) await pairByAddress(page, { port: display(unit).port, ...unit, show: unit.playlist });
  await goTo(page, "Devices");

  for (const unit of units) {
    await showing(page, unit, 1);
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
    await showing(page, unit, 2);
    expect(picture(unit).equals(before)).toBe(false);
    save(unit, "2");
  }
  await shot(page, "devices-after-buttons");

  for (const name of ["Add Device", "Widgets", "Playlists", "Settings"] as const) {
    await goTo(page, name);
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await shot(page, `page-${name.toLowerCase().replace(" ", "-")}`);
  }

  // A widget shown by itself, straight from its card, in place of the desk cube's playlist.
  const [kitchen, cube] = units;
  await goTo(page, "Widgets");
  await page.getByRole("button", { name: "More for Binary clock", exact: true }).click();
  await page.getByRole("menuitem", { name: "Show on..." }).click();
  const before = display(cube!).state.frames;
  await page.getByRole("button", { name: "Replace Morning on Desk cube" }).click();
  await expect(page.getByRole("button", { name: "Showing on Desk cube" })).toBeDisabled();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await framesAbove(cube!, before);
  await goTo(page, "Devices");
  await expect(showingOn(page, cube!)).toHaveText("Binary clock");
  await shot(page, "devices-one-widget");

  // Ports are only listed. Nothing is chosen, so no port is ever opened.
  await goTo(page, "Add Device");
  await page.getByRole("button", { name: "Choose USB port" }).click();
  await expect(page.getByRole("button", { name: "Refresh ports" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Only set up WiFi" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Install Display Hub on it" })).toBeDisabled();
  await page.getByRole("region", { name: "Board setup over USB" }).getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Choose USB port" })).toBeVisible();
  await goTo(page, "Devices");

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
    // Playlists start from their first page again; what each display shows survived.
    if (unit === cube) {
      await expect(tile(page, unit.name)).toContainText("Online");
      await expect(showingOn(page, unit)).toHaveText("Binary clock");
      await settled(unit);
    } else await showing(page, unit, 1);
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
  const count = display(kitchen!).state.frames;
  display(kitchen!).press(0, "single");
  await framesAbove(kitchen!, count);
  await showing(page, kitchen!, 2);
});
