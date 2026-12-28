// Launching the built app and driving the studio.
import { _electron as electron, expect, type ElectronApplication, type JSHandle, type Locator, type Page } from "@playwright/test";
import type { BrowserWindow } from "electron";
import { createRequire } from "node:module";
import { join } from "node:path";
import { sandboxArgs } from "../scripts/lib/sandbox.mjs";

export const ROOT = join(import.meta.dirname, "..");
export const SHOTS = join(ROOT, "test-results", "shots");

export interface Running { app: ElectronApplication; page: Page; problems: string[] }

/** No window opens on the desktop unless DISPLAY_HUB_E2E_HEADED is set. */
export async function launch(dataDir: string, { tray = false } = {}): Promise<Running> {
  const headless = process.env["DISPLAY_HUB_E2E_HEADED"] ? [] : ["--ozone-platform=headless"];
  const env = {
    ...process.env,
    DISPLAY_HUB_DATA_DIR: dataDir,
    DISPLAY_HUB_TRAY: tray ? "1" : "0",
    // A folder that does not exist: no test may ever have firmware it could write to a real board.
    DISPLAY_HUB_FIRMWARE_DIR: join(dataDir, "no-firmware"),
  } as Record<string, string>;
  delete env["VITE_DEV_SERVER_URL"];
  const app = await electron.launch({
    executablePath: createRequire(import.meta.url)("electron") as string,
    args: [...sandboxArgs(), ...headless, ROOT],
    env,
    // Playwright otherwise pretends the system is light, over the app's own choice.
    colorScheme: null,
  });
  const page = await app.firstWindow();
  const problems: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
  page.on("pageerror", (error) => problems.push(error.message));
  await page.setViewportSize({ width: 1280, height: 860 });
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  return { app, page, problems };
}

/** Killed, not closed: a test that failed with a draft open would leave quitting refused for ever. */
export async function kill({ app }: Running): Promise<void> {
  const child = app.process();
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once("exit", resolve));
  child.kill("SIGKILL");
  await exited;
}

/** The studio's own window, in main. The hidden drawing page has one too. */
export const studioWindow = ({ app }: Running): Promise<JSHandle<BrowserWindow>> => app.browserWindow(app.windows().find((page) => page.url().includes("/index.html"))!);

export const shot = (page: Page, name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true, animations: "disabled" });

/** Settings is in the title bar; the other pages are in the rail. */
export const goTo = (page: Page, name: "Devices" | "Add Device" | "Widgets" | "Playlists" | "Settings") =>
  (name === "Settings" ? page.getByRole("banner") : page.getByRole("navigation", { name: "Main" })).getByRole("button", { name, exact: true }).click();

export const tile = (page: Page, name: string): Locator => page.getByRole("article", { name, exact: true });

/** Opens a saved widget's page and goes behind "Edit widget". */
export async function editWidget(page: Page, name: string): Promise<void> {
  await goTo(page, "Widgets");
  await page.getByRole("button", { name: `Open ${name}`, exact: true }).click();
  await page.getByRole("button", { name: "Edit widget" }).click();
}

/** Pairs from the Add Device page. `show` is the name of a playlist or of a widget. */
export async function pairByAddress(page: Page, o: { port: number; code: string; name: string; show: string }): Promise<void> {
  await goTo(page, "Add Device");
  const form = page.locator("form").filter({ has: page.getByLabel("Address") });
  // It stays open after the first pairing, and a second click would close it.
  if (!(await form.isVisible())) await page.getByText("Add it by address").click();
  await form.getByLabel("Address").fill("127.0.0.1");
  await form.getByLabel("Port").fill(String(o.port));
  await form.getByRole("button", { name: "Pair", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("6-digit code shown on the display").fill(o.code);
  await dialog.getByLabel("Name").fill(o.name);
  await dialog.getByRole("combobox", { name: "Showing" }).click();
  await page.getByRole("option", { name: o.show, exact: true }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
}
