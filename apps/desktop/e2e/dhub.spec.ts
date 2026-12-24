// The built command line driving the built app: pair, build a screen, play it, and see it in the studio.
import { presets, toPng, VirtualDisplay } from "@display-hub/simulator";
import { expect, test } from "@playwright/test";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { goTo, launch, ROOT, SHOTS, shot, tile, type Running } from "./app.ts";

const CODE = "424242";
let dataDir: string;
let display: VirtualDisplay;
let running: Running | null = null;

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  dataDir = mkdtempSync(join(tmpdir(), "display-hub-e2e-"));
  writeFileSync(join(dataDir, "cli.json"), JSON.stringify({ enabled: true, access: "full" }));
  const { model, panel, buttons, battery } = presets.cyd;
  display = new VirtualDisplay({ id: "02d15be2e0d0", model, panel, buttons, battery, port: 0, host: "127.0.0.1", code: CODE, advertise: false });
  await display.start();
});
test.afterAll(async () => {
  await running?.app.close().catch(() => undefined);
  await display.stop();
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

function dhub(...args: string[]): Promise<{ code: number; json: any; err: string }> {
  return new Promise((resolve) => {
    execFile(join(ROOT, "packaging/dhub"), [...args, "--json"], { env: { ...process.env, DISPLAY_HUB_DATA_DIR: dataDir } }, (error, out, err) =>
      resolve({ code: error ? Number(error.code) : 0, json: out ? JSON.parse(out) : null, err }));
  });
}
const ok = async (...args: string[]) => {
  const result = await dhub(...args);
  expect(result, args.join(" ")).toMatchObject({ code: 0, err: "" });
  return result.json;
};

/** The most any colour channel differs between two PNGs; 255 when their sizes do. Electron decodes them. */
const largestDifference = ({ app }: Running, a: Buffer, b: Buffer): Promise<number> =>
  app.evaluate(({ nativeImage }, files) => {
    const [x, y] = files.map((data) => nativeImage.createFromBuffer(Buffer.from(data, "base64")).toBitmap());
    return x!.length !== y!.length || !x!.length ? 255 : x!.reduce((most, value, i) => Math.max(most, Math.abs(value - y![i]!)), 0);
  }, [a.toString("base64"), b.toString("base64")]);

test("dhub pairs a display, builds a screen and plays it, live in the studio", async () => {
  expect((await dhub("status")).code).toBe(3);
  running = await launch(dataDir);
  const { page } = running;
  await expect.poll(async () => (await dhub("status")).code).toBe(0);

  await ok("displays", "pair", `127.0.0.1:${display.port}`);
  await ok("displays", "pair", "--code", CODE, "--name", "Kitchen");
  await expect(tile(page, "Kitchen")).toBeVisible();

  await ok("screens", "create", "From dhub", "--layout", "columns");
  await ok("screens", "set", "From dhub", "1", "text", "--option", "text=Made by dhub");
  await ok("screens", "set", "From dhub", "2", "image", "--file", join(ROOT, "build/icons/256x256.png"));
  await ok("playlists", "create", "Only this", "From dhub", "--seconds", "600");
  await ok("displays", "playlist", "Kitchen", "Only this");
  await expect(tile(page, "Kitchen")).toContainText("Online, showing From dhub");

  // The preview must be what the display received, give or take its 16-bit colour.
  const file = join(dataDir, "preview.png");
  await ok("screens", "preview", "From dhub", "--out", file, "--display", "Kitchen");
  const preview = readFileSync(file);
  await expect.poll(() => largestDifference(running!, preview, toPng(display.snapshot()))).toBeLessThanOrEqual(8);
  writeFileSync(join(SHOTS, "dhub-display.png"), toPng(display.snapshot()));
  expect(display.state.lastFault).toBeNull();

  await goTo(page, "Screens");
  await expect(page.getByText("From dhub").first()).toBeVisible();
  await shot(page, "dhub-screens");

  const refused = await dhub("screens", "delete", "From dhub");
  expect(refused.code).toBe(2);
  expect(refused.err).toContain("Only this");
  await ok("screens", "delete", "From dhub", "--yes");
  await expect(page.getByText("From dhub")).toHaveCount(0);
  await ok("displays", "remove", "Kitchen", "--yes");
  await goTo(page, "Devices");
  await expect(page.getByText("No displays yet")).toBeVisible();
  expect(running.problems).toEqual([]);
});
