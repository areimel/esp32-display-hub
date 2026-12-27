// The title bar the app draws itself: window buttons, app menu and the light and dark themes.
import { expect, test, type Page } from "@playwright/test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { goTo, kill, launch, shot, studioWindow, type Running } from "./app.ts";

let dataDir: string;
let running: Running;

test.beforeEach(() => { dataDir = mkdtempSync(join(tmpdir(), "display-hub-e2e-")); });
test.afterEach(async () => {
  await kill(running);
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const bar = (page: Page) => page.getByRole("banner");
const button = (page: Page, name: string) => bar(page).getByRole("button", { name, exact: true });

/** Counts calls to the window's own methods: a headless window manager does not really minimize or maximize. */
const spy = async () => (await studioWindow(running)).evaluate((window) => {
  const calls: string[] = [];
  (globalThis as unknown as { calls: string[] }).calls = calls;
  let maximized = false;
  window.minimize = () => { calls.push("minimize"); };
  window.isMaximized = () => maximized;
  window.maximize = () => { calls.push("maximize"); maximized = true; window.emit("maximize"); };
  window.unmaximize = () => { calls.push("unmaximize"); maximized = false; window.emit("unmaximize"); };
});
const calls = () => running.app.evaluate(() => (globalThis as unknown as { calls: string[] }).calls);
const visible = async () => (await studioWindow(running)).evaluate((window) => window.isVisible());
const isDark = (page: Page) => page.evaluate(() => document.documentElement.classList.contains("dark"));

async function choose(page: Page, mode: "System" | "Light" | "Dark"): Promise<void> {
  await button(page, "Appearance").click();
  await page.getByRole("menuitemradio", { name: mode }).click();
}

test("the window buttons work, and close hides to the tray", async () => {
  running = await launch(dataDir, { tray: true });
  const { page } = running;
  await spy();
  await button(page, "Minimize").click();
  await button(page, "Maximize").click();
  await button(page, "Restore").click();
  await expect(button(page, "Maximize")).toBeVisible();
  expect(await calls()).toEqual(["minimize", "maximize", "unmaximize"]);
  await button(page, "Close").click();
  await expect.poll(visible).toBe(false);
  expect(running.problems).toEqual([]);
});

test("the window buttons work over an open dialog and leave it open", async () => {
  running = await launch(dataDir, { tray: true });
  const { page } = running;
  await spy();
  await goTo(page, "Screens");
  await page.getByRole("button", { name: "New screen" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  // By role: the dialog must not hide them from assistive tech, as it does the rest of the page.
  await page.getByRole("button", { name: "Minimize", exact: true }).click();
  await expect.poll(calls).toEqual(["minimize"]);
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("whatever opens over the bar can be clicked, not dragged", async () => {
  running = await launch(dataDir);
  const { page } = running;
  const region = (selector: string) => page.locator(selector).first().evaluate((element) => getComputedStyle(element).getPropertyValue("-webkit-app-region"));
  expect(await region(".titlebar")).toBe("drag");
  for (const name of ["Appearance", "Menu", "Settings", "Close"]) {
    expect(await button(page, name).evaluate((element) => getComputedStyle(element).getPropertyValue("-webkit-app-region")), name).toBe("no-drag");
  }
  await button(page, "Menu").click();
  expect(await region("[data-radix-popper-content-wrapper]")).toBe("no-drag");
  await page.keyboard.press("Escape");
  await goTo(page, "Screens");
  await page.getByRole("combobox").first().click();
  expect(await region('[data-slot="select-content"]')).toBe("no-drag");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "New screen" }).first().click();
  expect(await region('[data-slot="dialog-content"]')).toBe("no-drag");
});

test("the menu pastes into the field that was in use", async () => {
  running = await launch(dataDir);
  const { app, page } = running;
  await goTo(page, "Screens");
  await page.getByRole("button", { name: "Edit Digital clock" }).click();
  const name = page.getByLabel("Screen name");
  await name.fill("");
  await app.evaluate(({ clipboard }) => clipboard.writeText("Pasted name"));
  await name.focus();
  await button(page, "Menu").click();
  await page.getByRole("menuitem", { name: "Paste" }).click();
  await expect(name).toHaveValue("Pasted name");
});

test("quitting from the menu still asks about unsaved changes", async () => {
  running = await launch(dataDir, { tray: true });
  const { app, page } = running;
  await goTo(page, "Screens");
  await page.getByRole("button", { name: "Edit Digital clock" }).click();
  await page.getByLabel("Screen name").fill("Changed");
  await app.evaluate(({ dialog }) => {
    const state = globalThis as unknown as { asked?: number };
    dialog.showMessageBoxSync = () => { state.asked = (state.asked ?? 0) + 1; return 1; }; // Cancel
  });
  await button(page, "Menu").click();
  await page.getByRole("menuitem", { name: "Quit" }).click();
  await expect.poll(() => app.evaluate(() => (globalThis as unknown as { asked?: number }).asked ?? 0)).toBe(1);
  await expect(page.getByLabel("Screen name")).toHaveValue("Changed");
});

test("a chosen theme is kept, and set on the window and the page after a restart", async () => {
  running = await launch(dataDir);
  await expect.poll(() => isDark(running.page)).toBe(true);
  await choose(running.page, "Light");
  await expect.poll(() => isDark(running.page)).toBe(false);
  await expect.poll(() => JSON.parse(readFileSync(join(dataDir, "appearance.json"), "utf8"))).toEqual({ mode: "light" });
  await kill(running);

  running = await launch(dataDir);
  await expect.poll(() => isDark(running.page)).toBe(false);
  expect(await running.app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe("light");
  expect(await (await studioWindow(running)).evaluate((window) => window.getBackgroundColor().toLowerCase())).toBe("#f6f3ea");
});

test("a damaged appearance file falls back to dark", async () => {
  writeFileSync(join(dataDir, "appearance.json"), "{ not json");
  running = await launch(dataDir);
  await expect.poll(() => isDark(running.page)).toBe(true);
});

test("the bar and its close button stay when zoomed in", async () => {
  running = await launch(dataDir);
  const { page } = running;
  // What an 800 px window at 200% leaves the page.
  await page.setViewportSize({ width: 400, height: 300 });
  const box = await button(page, "Close").boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 400).toBe(true);
  await shot(page, "titlebar-zoomed");
});

test("every page in both themes", async () => {
  running = await launch(dataDir);
  const { page } = running;
  for (const mode of ["Light", "Dark"] as const) {
    await choose(page, mode);
    for (const width of [1280, 800]) {
      await page.setViewportSize({ width, height: 860 });
      for (const name of ["Devices", "Screens", "Playlists", "Settings"] as const) {
        await goTo(page, name);
        await page.waitForTimeout(400);
        // Only the page area scrolls: a document taller than the window would take the title bar with it.
        expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), `${name} at ${width}`).toBeLessThanOrEqual(0);
        await shot(page, `theme-${mode}-${width}-${name}`.toLowerCase());
      }
    }
    await goTo(page, "Screens");
    await page.getByRole("button", { name: "Edit Digital clock" }).click();
    await page.waitForTimeout(400);
    await shot(page, `theme-${mode}-editor`.toLowerCase());
    await button(page, "Menu").click();
    await shot(page, `theme-${mode}-menu`.toLowerCase());
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Back to screens" }).click();
    await page.getByRole("button", { name: "New screen" }).first().click();
    await page.waitForTimeout(400);
    await shot(page, `theme-${mode}-dialog`.toLowerCase());
    await page.keyboard.press("Escape");
  }
  expect(running.problems).toEqual([]);
});
