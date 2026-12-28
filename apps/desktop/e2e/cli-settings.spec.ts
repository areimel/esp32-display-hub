// Settings turns the command line on and off, and the socket follows.
import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { goTo, launch, SHOTS, shot, type Running } from "./app.ts";

let dataDir: string;
let running: Running | null = null;

test.beforeAll(() => {
  mkdirSync(SHOTS, { recursive: true });
  dataDir = mkdtempSync(join(tmpdir(), "display-hub-e2e-"));
});
test.afterAll(async () => {
  await running?.app.close().catch(() => undefined);
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const socket = () => join(dataDir, "cli.sock");

/** One request over the socket, the way `dhub` makes it. */
function call(method: string, ...args: unknown[]): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const connection = createConnection(socket(), () => connection.write(`${JSON.stringify({ method, args })}\n`));
    let text = "";
    connection.setEncoding("utf8");
    connection.on("data", (chunk) => { text += chunk; });
    connection.on("error", reject);
    connection.on("end", () => resolve(JSON.parse(text.trim())));
  });
}

async function openSettings(): Promise<Page> {
  running = await launch(dataDir);
  await goTo(running.page, "Settings");
  return running.page;
}

test("turns the command line on, limits it, turns it off and remembers", async () => {
  let page = await openSettings();
  const toggle = () => page.getByRole("switch", { name: "Command line" });
  const access = (name: string) => page.getByRole("radiogroup", { name: "Command line access" }).getByRole("radio", { name });
  const status = (text: string) => page.getByRole("status").filter({ hasText: new RegExp(`^${text}$`) });

  await expect(toggle()).not.toBeChecked();
  await expect(status("Off")).toBeVisible();
  await expect(access("Full control")).toBeChecked();
  await expect(page.getByRole("group", { name: "Connect this computer" })).toBeHidden();
  expect(existsSync(socket())).toBe(false);

  await toggle().click();
  await expect(status("Ready")).toBeVisible();
  expect(statSync(socket()).mode & 0o777).toBe(0o600);
  expect(await call("info")).toMatchObject({ ok: true, value: { access: "full" } });

  // Main writes the clipboard: the page itself is refused.
  const clipboard = () => running!.app.evaluate(({ clipboard }) => clipboard.readText());
  await page.getByRole("button", { name: "Copy: Connect this computer" }).click();
  await expect.poll(clipboard).toBe("pnpm cli setup");
  await expect(page.getByText("Copied")).toBeVisible();
  await page.getByRole("button", { name: "Copy: Tell any other AI agent" }).click();
  await expect.poll(clipboard).toBe('Run "dhub guide" to learn how to control my Display Hub displays.');

  // Its own settings are out of reach for the command line and for the hub bridge.
  expect(await call("configure", { enabled: true, access: "full" })).toMatchObject({ ok: false });
  expect(await page.evaluate(() => window.displayHub.invoke("configure", [{ enabled: false }]))).toMatchObject({ ok: false });
  expect(await page.evaluate(() => window.displayHub.cli.copy("other" as "setup"))).toMatchObject({ ok: false });
  await shot(page, "settings-command-line");

  await access("Read only").click();
  await expect(access("Read only")).toBeChecked();
  await expect.poll(() => call("info")).toMatchObject({ value: { access: "read" } });
  expect(await call("deleteWidget", "digital-clock")).toMatchObject({ ok: false, message: expect.stringContaining("read only") });

  await toggle().click();
  await expect(status("Off")).toBeVisible();
  expect(existsSync(socket())).toBe(false);

  await toggle().click();
  await expect(status("Ready")).toBeVisible();
  expect(running!.problems).toEqual([]);
  await running!.app.close();
  expect(existsSync(socket())).toBe(false);

  page = await openSettings();
  await expect(status("Ready")).toBeVisible();
  await expect(toggle()).toBeChecked();
  await expect(access("Read only")).toBeChecked();
  expect(await call("info")).toMatchObject({ ok: true, value: { access: "read" } });
  expect(running!.problems).toEqual([]);
});
