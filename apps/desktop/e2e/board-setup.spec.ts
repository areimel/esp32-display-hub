// Setting up a board and keeping networks, against a pretend board.
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { goTo, launch, SHOTS, shot, type Running } from "./app.ts";
import { fakeBoard } from "./fakeBoard.ts";

let dataDir: string;
let running: Running;

test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));
test.beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "display-hub-e2e-"));
  running = await launch(dataDir);
  await goTo(running.page, "Add Device");
});
test.afterEach(async () => {
  expect(running.problems).toEqual([]);
  await running.app.close().catch(() => undefined);
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const flow = (page: Page) => page.getByRole("region", { name: "Board setup over USB" });

async function choosePort(page: Page): Promise<void> {
  await button(page, "Choose USB port").click();
  const port = page.getByRole("radio", { name: "Pretend board · ttyFAKE0" });
  await expect(port).not.toBeChecked();
  await port.check();
}

test("installs with a backup and a typed network that does not join, then joins WiFi again", async () => {
  const { app, page } = running;
  const fake = await fakeBoard(app, { encrypted: false });
  await choosePort(page);
  await shot(page, "board-1-port");
  await button(page, "Install Display Hub on it").click();

  await expect(page.getByLabel("Board", { exact: true })).toHaveValue("");
  await expect(button(page, "Install")).toBeDisabled();
  await expect(page.getByRole("switch", { name: "Save a backup first" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "Erase everything first" })).not.toBeChecked();
  await page.getByLabel("Board", { exact: true }).selectOption("two");
  await expect(button(page, "Install")).toBeDisabled();
  await page.getByLabel("Network name").fill("Example Net");
  await expect(button(page, "Install")).toBeEnabled();
  await page.getByLabel("Password").fill("wrong-password");
  await expect(page.getByRole("switch", { name: "Remember this network" })).toBeChecked();
  await expect(flow(page)).toContainText("stored as plain text");
  await shot(page, "board-2-install");
  await button(page, "Install").click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Board Two");
  await expect(confirm).toContainText("ttyFAKE0");
  await expect(confirm).toContainText('joins the network "Example Net"');
  await expect(page.getByLabel("Password")).toHaveValue("");
  await shot(page, "board-3-confirm");
  expect(await fake.calls("flash")).toEqual([]);
  await confirm.getByRole("button", { name: "Install on this board" }).click();
  await expect.poll(() => fake.calls("flash")).toEqual([[{
    port: { name: "ttyFAKE0", id: "1:2:3" }, board: "two", backup: true, erase: false,
    network: { ssid: "Example Net", password: "wrong-password", remember: true },
  }]]);

  await fake.progress({ step: "writing", done: 250, total: 1000 });
  await expect(page.getByRole("progressbar", { name: "Installing Display Hub" })).toHaveAttribute("aria-valuenow", "25");
  await expect(page.getByText("Do not unplug the board.")).toBeVisible();
  await shot(page, "board-4-writing");

  // Leaving the page does not stop the job.
  await goTo(page, "Settings");
  await fake.progress({ step: "writing", done: 750, total: 1000 });
  await goTo(page, "Add Device");
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "75");
  expect(await fake.calls("cancel")).toEqual([]);

  await fake.progress(null);
  await fake.finish({ ok: true, value: {
    board: "Board Two", version: "1.2.3", backup: "/pretend/backups/ttyFAKE0.bin",
    wifi: { network: "Example Net", joined: false, message: "The display could not join that network." },
  } });
  // The install worked and stays on screen; WiFi is offered again with the reason.
  await expect(flow(page)).toContainText("/pretend/backups/ttyFAKE0.bin");
  await expect(page.getByRole("alert")).toHaveText("The display could not join that network.");
  await expect(page.getByLabel("Network name")).toHaveValue("Example Net");
  await expect(page.getByLabel("Password")).toHaveValue("");
  await shot(page, "board-6-wrong-password");

  await page.getByLabel("Password").fill("right-password");
  await button(page, "Connect").click();
  await fake.progress({ step: "wifi", done: 0, total: 0 });
  await expect(flow(page).getByRole("status")).toHaveText("Joining the network…");
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await fake.progress(null);
  await fake.finish({ ok: true, value: { name: "Desk board", url: null } });
  await expect(flow(page)).toContainText("Desk board is on Example Net.");
  await expect(flow(page)).toContainText("It will appear in the list on this page shortly.");
  expect((await fake.calls("wifi")).at(-1)).toEqual([{ port: { name: "ttyFAKE0", id: "1:2:3" }, network: { ssid: "Example Net", password: "right-password", remember: true } }]);
  expect(await fake.calls("flash")).toHaveLength(1);
  await shot(page, "board-7-joined");
});

test("installs onto a saved network in one go", async () => {
  const { app, page } = running;
  const fake = await fakeBoard(app, { saved: ["Example Net", "Office"] });
  await choosePort(page);
  await button(page, "Install Display Hub on it").click();
  await page.getByLabel("Board", { exact: true }).selectOption("one");
  // The first saved network, by name, is chosen without a password.
  await expect(page.getByLabel("Network", { exact: true })).toHaveValue("saved:Example Net");
  await expect(page.getByLabel("Password")).toHaveCount(0);
  await button(page, "Install").click();
  await expect(page.getByRole("alertdialog")).toContainText('joins the saved network "Example Net"');
  await button(page, "Install on this board").click();
  await expect.poll(() => fake.calls("flash")).toEqual([[{
    port: { name: "ttyFAKE0", id: "1:2:3" }, board: "one", backup: true, erase: false, network: { saved: "Example Net" },
  }]]);
  await fake.progress(null);
  await fake.finish({ ok: true, value: {
    board: "Board One", version: "1.2.3", backup: "/pretend/backups/ttyFAKE0.bin",
    wifi: { network: "Example Net", joined: true },
  } });
  await expect(flow(page)).toContainText("Board One is on Example Net.");
  await shot(page, "board-8-saved-joined");
});

test("installs and leaves WiFi as it is", async () => {
  const { app, page } = running;
  const fake = await fakeBoard(app, { saved: ["Example Net"] });
  await choosePort(page);
  await button(page, "Install Display Hub on it").click();
  await page.getByLabel("Board", { exact: true }).selectOption("one");
  await page.getByLabel("Network", { exact: true }).selectOption("none");
  await expect(page.getByLabel("Network name")).toHaveCount(0);
  await button(page, "Install").click();
  await expect(page.getByRole("alertdialog")).toContainText("Its WiFi is left as it is.");
  await button(page, "Install on this board").click();
  await expect.poll(() => fake.calls("flash")).toEqual([[{
    port: { name: "ttyFAKE0", id: "1:2:3" }, board: "one", backup: true, erase: false, network: null,
  }]]);
  await fake.progress(null);
  await fake.finish({ ok: true, value: { board: "Board One", version: "1.2.3", backup: "/pretend/backups/ttyFAKE0.bin", wifi: null } });
  await expect(flow(page)).toContainText("Installed Display Hub 1.2.3 on Board One.");
  await expect(page.getByRole("button", { name: "Connect" })).toHaveCount(0);
  await shot(page, "board-9-installed");
});

test("asks before stopping a write, and shows a job started elsewhere as busy", async () => {
  const { app, page } = running;
  const fake = await fakeBoard(app);

  await fake.progress({ step: "backup", done: 1, total: 4 });
  await expect(flow(page)).toContainText("Another board job is running");
  await expect(button(page, "Choose USB port")).toBeHidden();
  await shot(page, "board-busy");
  await fake.progress(null);

  await choosePort(page);
  await button(page, "Install Display Hub on it").click();
  await page.getByLabel("Board", { exact: true }).selectOption("one");
  await expect(button(page, "Install")).toBeDisabled(); // no network is named yet
  await page.getByLabel("Network", { exact: true }).selectOption("none");
  await button(page, "Install").click();
  await button(page, "Install on this board").click();
  await fake.progress({ step: "writing", done: 1, total: 2 });
  await button(page, "Stop").click();
  const confirm = page.getByRole("alertdialog");
  await shot(page, "board-stop-confirm");
  await confirm.getByRole("button", { name: "Cancel" }).click();
  expect(await fake.calls("cancel")).toEqual([]);
  await button(page, "Stop").click();
  await confirm.getByRole("button", { name: "Stop anyway" }).click();
  await expect.poll(() => fake.calls("cancel")).toHaveLength(1);
  await fake.progress(null);
  await expect(page.getByRole("alert")).toHaveText("Stopped. Install again before you use the board.");
  await expect(page.getByLabel("Board", { exact: true })).toHaveValue("one");
});

test("without firmware, says so and still sets up WiFi", async () => {
  const { app, page } = running;
  // The real app first, with an empty firmware folder. Ports are listed and none is chosen.
  await button(page, "Choose USB port").click();
  await expect(flow(page)).toContainText("This copy of the app has no firmware to install.");
  await button(page, "Cancel").click();

  await fakeBoard(app, { boards: false });
  await choosePort(page);
  await expect(button(page, "Install Display Hub on it")).toBeDisabled();
  await shot(page, "board-no-firmware");
  await button(page, "Only set up WiFi").click();
  await expect(page.getByLabel("Network name")).toBeVisible();
});

test("adds and forgets saved networks, and offers them for a board", async () => {
  const { app, page } = running;
  const fake = await fakeBoard(app);
  await goTo(page, "Settings");
  await expect(page.getByText("No saved networks.")).toBeVisible();
  const form = page.getByRole("form", { name: "Add a network" });
  await form.getByLabel("Network name").fill("Example Net");
  await form.getByLabel("Password").fill("example-password");
  await form.getByRole("button", { name: "Save network" }).click();
  const list = page.getByRole("list", { name: "Saved networks" });
  await expect(list).toContainText("Example Net");
  await expect(form.getByLabel("Password")).toHaveValue("");
  await expect(form.getByLabel("Network name")).toHaveValue("");
  await expect(page.getByText("stored as plain text")).toHaveCount(0);
  await shot(page, "settings-saved-networks");

  await goTo(page, "Add Device");
  await choosePort(page);
  await button(page, "Only set up WiFi").click();
  await page.getByLabel("Network", { exact: true }).selectOption({ label: "Example Net" });
  await expect(page.getByLabel("Password")).toHaveCount(0);
  await button(page, "Connect").click();
  await expect.poll(() => fake.calls("wifi")).toEqual([[{ port: { name: "ttyFAKE0", id: "1:2:3" }, network: { saved: "Example Net" } }]]);
  await fake.finish({ ok: true, value: { name: "Desk board", url: null } });

  await goTo(page, "Settings");
  await button(page, "Forget Example Net").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Forget" }).click();
  await expect(page.getByText("No saved networks.")).toBeVisible();
});
