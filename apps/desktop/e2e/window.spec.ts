// The studio window: what it may not do, and what closing it means with and without a tray.
import { expect, test } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { goTo, launch, type Running } from "./app.ts";

let dataDir: string;
let running: Running;

test.beforeEach(() => { dataDir = mkdtempSync(join(tmpdir(), "display-hub-e2e-")); });
test.afterEach(async () => {
  // Killed, not closed: a test that failed with a draft open would leave quitting refused for ever.
  const child = running.app.process();
  if (child.exitCode === null && child.signalCode === null) {
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill("SIGKILL");
    await exited;
  }
  // Chromium's helpers can still be writing for a moment after the main process is gone.
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const studio = () => running.app.evaluate(({ BrowserWindow }) => {
  const window = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes("/index.html"));
  return window ? { visible: window.isVisible() } : null;
});
const closeStudio = () => running.app.evaluate(({ BrowserWindow }) => {
  BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes("/index.html"))?.close();
});

test("the page has no Node, no network, no new windows and no navigation", async () => {
  running = await launch(dataDir);
  const { page } = running;
  const url = page.url();
  expect(await page.evaluate(() => [typeof (window as never)["require"], typeof (window as never)["process"]])).toEqual(["undefined", "undefined"]);
  expect(await page.evaluate(() => fetch("https://example.com").then(() => "loaded", () => "blocked"))).toBe("blocked");
  expect(await page.evaluate(() => window.open("https://example.com") === null)).toBe(true);
  await page.evaluate(() => { window.location.href = "https://example.com"; });
  await page.waitForTimeout(500);
  expect(page.url()).toBe(url);
  const refused = await page.evaluate(() => window.displayHub.invoke("stop", []));
  expect(refused).toMatchObject({ ok: false });
});

test("closing hides to the tray", async () => {
  running = await launch(dataDir, { tray: true });
  await expect.poll(studio).toEqual({ visible: true });
  await closeStudio();
  await expect.poll(studio).toEqual({ visible: false });
});

test("quitting with an unsaved screen asks once; hiding does not ask", async () => {
  running = await launch(dataDir, { tray: true });
  const { app, page } = running;
  await goTo(page, "Screens");
  await page.getByRole("button", { name: "Edit Digital clock" }).click();
  await page.getByLabel("Screen name").fill("Changed");
  await expect(page.getByText("Unsaved changes")).toBeVisible();

  // The native dialog cannot be clicked: main's call is replaced, answering as told.
  const answer = (response: number) => app.evaluate(({ dialog }, value) => {
    const state = globalThis as unknown as { asked?: number };
    dialog.showMessageBoxSync = () => { state.asked = (state.asked ?? 0) + 1; return value; };
  }, response);
  const asked = () => app.evaluate(() => (globalThis as unknown as { asked?: number }).asked ?? 0);

  await answer(1); // Cancel
  await closeStudio();
  await expect.poll(studio).toEqual({ visible: false });
  expect(await asked()).toBe(0);

  await app.evaluate(({ app: electron }) => electron.quit());
  await expect.poll(asked).toBe(1);
  await expect.poll(studio).toEqual({ visible: true });
  await expect(page.getByLabel("Screen name")).toHaveValue("Changed");

  await answer(0); // Quit without saving
  const exited = new Promise((resolve) => app.process().once("exit", resolve));
  await app.evaluate(({ app: electron }) => electron.quit()).catch(() => undefined);
  expect(await exited).toBe(0);
});

test("closing quits when there is no tray", async () => {
  running = await launch(dataDir);
  const exited = new Promise((resolve) => running.app.process().once("exit", resolve));
  await closeStudio().catch(() => undefined); // the app can be gone before it answers
  expect(await exited).toBe(0);
});
