// Filling a playlist with widgets in the studio.
import { expect, test } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { goTo, kill, launch, type Running } from "./app.ts";

let dataDir: string;
let running: Running;

test.beforeEach(() => { dataDir = mkdtempSync(join(tmpdir(), "display-hub-e2e-")); });
test.afterEach(async () => {
  await kill(running);
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

test("several widgets can be added to an empty playlist in one go", async () => {
  running = await launch(dataDir);
  const { page } = running;
  await goTo(page, "Playlists");
  await page.getByRole("button", { name: "New playlist" }).first().click();
  await expect(page.getByRole("textbox", { name: "Playlist name" })).toHaveValue("New playlist");
  await page.getByRole("button", { name: "Add widgets" }).click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("button", { name: "Add Word clock", exact: true }).click();
  // The page is behind the open picker, so it is only found as hidden content.
  await expect(page.getByRole("button", { name: "Edit page 1, Word clock", includeHidden: true })).toBeVisible();
  await expect(picker, "the picker stays open after the first pick").toBeVisible();
  await picker.getByRole("button", { name: "Add Digital clock", exact: true }).click();
  await picker.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: /^Edit page \d/ })).toHaveCount(2);
  expect(running.problems).toEqual([]);
});
