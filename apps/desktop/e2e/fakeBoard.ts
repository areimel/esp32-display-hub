// Stands in for main's board setup, so no test can reach a real port, board or keyring.
import type { ElectronApplication } from "@playwright/test";
import type { Progress } from "../electron/setup/types.ts";

export interface Call { method: string; args: unknown[] }
interface Fake { calls: Call[]; finish: ((reply: unknown) => void) | null }
export interface FakeOptions { boards?: boolean; encrypted?: boolean; saved?: string[] }

/** `flash` and `wifi` stay open until `finish`; everything else answers at once. */
export async function fakeBoard(app: ElectronApplication, { boards = true, encrypted = true, saved: initial = [] }: FakeOptions = {}) {
  await app.evaluate(({ ipcMain }, options) => {
    const fake: Fake = { calls: [], finish: null };
    (globalThis as unknown as { fake: Fake }).fake = fake;
    const saved = new Set<string>(options.saved);
    const answers: Record<string, (args: unknown[]) => unknown> = {
      ports: () => [{ name: "ttyFAKE0", id: "1:2:3", label: "Pretend board · ttyFAKE0" }],
      boards: () => (options.boards ? [
        { id: "one", label: "Board One", chip: "ESP32", version: "1.2.3" },
        { id: "two", label: "Board Two", chip: "ESP32", version: "1.2.3" },
      ] : []),
      networks: () => ({ names: [...saved].sort(), encrypted: options.encrypted }),
      saveNetwork: ([ssid]) => void saved.add(ssid as string),
      forgetNetwork: ([ssid]) => void saved.delete(ssid as string),
      cancel: () => fake.finish?.({ ok: false, message: "Stopped." }),
    };
    ipcMain.removeHandler("setup:call");
    ipcMain.handle("setup:call", (_event, method: string, args: unknown[]) => {
      fake.calls.push({ method, args });
      if (method === "flash" || method === "wifi") return new Promise((resolve) => { fake.finish = resolve; });
      return { ok: true, value: answers[method]!(args) };
    });
  }, { boards, encrypted, saved: initial });

  const state = <T>(read: "calls") => app.evaluate((_electron, key) => (globalThis as unknown as { fake: Fake }).fake[key], read) as Promise<T>;
  return {
    calls: async (method: string): Promise<unknown[][]> => (await state<Call[]>("calls")).filter((c) => c.method === method).map((c) => c.args),
    progress: (progress: Progress | null) => app.evaluate(({ BrowserWindow }, value) => {
      BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes("/index.html"))!.webContents.send("setup:progress", value);
    }, progress),
    finish: (reply: { ok: true; value: unknown } | { ok: false; message: string }) =>
      app.evaluate((_electron, value) => (globalThis as unknown as { fake: Fake }).fake.finish!(value), reply),
  };
}
