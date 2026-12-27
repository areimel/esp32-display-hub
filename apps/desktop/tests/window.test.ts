import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppearance, loadAppearance, windowBackground } from "../electron/appearance.ts";
import { APPEARANCE_GET, APPEARANCE_SET, WINDOW_RUN, WINDOW_STATE, type Bridge } from "../electron/ipc/channels.ts";
import { actionAllowed, menuGroups, windowActionIds } from "../electron/ipc/windowActions.ts";
import { registerWindowBridge } from "../electron/ipc/windowBridge.ts";
import { menuTemplate } from "../electron/menu.ts";
import { createShellHost, shortcutLabel } from "../renderer/shellHost.ts";

type Handler = (event: unknown, ...args: unknown[]) => unknown;
const handlers = new Map<string, Handler>();
vi.mock("electron", () => ({
  ipcMain: {
    handle: (channel: string, handler: Handler) => handlers.set(channel, handler),
    removeHandler: (channel: string) => handlers.delete(channel),
  },
  Menu: {},
}));

describe("window actions", () => {
  it("keeps reload and developer tools out of the packaged app", () => {
    for (const id of ["reload", "toggle-devtools"] as const) {
      expect(actionAllowed(id, true)).toBe(false);
      expect(actionAllowed(id, false)).toBe(true);
      expect(menuGroups(false).flat()).not.toContain(id);
      expect(menuGroups(true).flat()).toContain(id);
    }
    expect(actionAllowed("quit", true)).toBe(true);
  });

  it("lists only known actions in the menus", () => {
    for (const id of menuGroups(true).flat()) expect(windowActionIds).toContain(id);
  });

  it("gives every shortcut to the native menu, with roles for editing", () => {
    for (const mac of [false, true]) {
      const run = vi.fn();
      const items = menuTemplate(mac, false, run).flatMap((menu) => (Array.isArray(menu.submenu) ? menu.submenu : [menu]));
      const keys = items.map((item) => item.accelerator);
      expect(keys).toEqual(expect.arrayContaining(["CmdOrCtrl+M", "CmdOrCtrl+W", "CmdOrCtrl+=", "CmdOrCtrl+Plus", "CmdOrCtrl+V"]));
      expect(keys).not.toContain("CmdOrCtrl+R");
      expect(keys.includes("CmdOrCtrl+Q")).toBe(!mac); // the Mac's app menu has its own
      expect(items.find((item) => item.label === "Paste")).toMatchObject({ role: "paste" });
    }
  });
});

describe("appearance", () => {
  let dir: string;
  beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "dh-appearance-")); });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("is dark when there is no usable file", async () => {
    const path = join(dir, "appearance.json");
    expect(loadAppearance(path)).toBe("dark");
    for (const content of ["", "{", "null", "\"light\"", "{\"mode\":\"sepia\"}"]) {
      await writeFile(path, content);
      expect(loadAppearance(path)).toBe("dark");
    }
  });

  it("applies the saved choice at once and keeps a new one", async () => {
    const path = join(dir, "appearance.json");
    const theme = { themeSource: "system" as "system" | "light" | "dark" };
    const appearance = createAppearance(path, theme);
    expect(theme.themeSource).toBe("dark");
    await appearance.set("light");
    expect(theme.themeSource).toBe("light");
    expect(appearance.get()).toBe("light");
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual({ mode: "light" });
    expect(loadAppearance(path)).toBe("light");
  });

  it("paints the window in the studio's own background", async () => {
    const css = await readFile(join(import.meta.dirname, "../../../packages/studio/src/styles.css"), "utf8");
    const backgrounds = [...css.matchAll(/--background: (#\w+);/g)].map((match) => match[1]);
    expect(backgrounds).toEqual([windowBackground(false), windowBackground(true)]); // light, then dark
  });
});

describe("window bridge", () => {
  const origin = "displayhub-app://renderer";
  const rig = (packaged: boolean) => {
    const frame = { url: `${origin}/index.html` };
    const contents = { mainFrame: frame, undo: vi.fn(), reload: vi.fn(), getZoomLevel: () => 1, setZoomLevel: vi.fn() };
    const window = {
      webContents: contents, isDestroyed: () => false, isMaximized: () => true, isFullScreen: () => false, isFocused: () => true,
      unmaximize: vi.fn(), maximize: vi.fn(), close: vi.fn(),
    };
    const quit = vi.fn();
    const appearance = { get: vi.fn(() => "dark" as const), set: vi.fn() };
    const remove = registerWindowBridge({ window: () => window as never, quit, packaged, origin, appearance });
    const call = (channel: string, ...args: unknown[]) => handlers.get(channel)!({ senderFrame: frame }, ...args);
    return { window, contents, quit, appearance, remove, call };
  };
  afterEach(() => handlers.clear());

  it("refuses other senders and unknown values", async () => {
    const { call, window, appearance, quit, remove } = rig(false);
    expect(await handlers.get(WINDOW_RUN)!({ senderFrame: { url: `${origin}/index.html` } }, "close")).toEqual({ ok: false, message: "Refused." });
    for (const args of [[], ["force-reload"], ["__proto__"], ["close", "close"], [1]]) {
      expect(await call(WINDOW_RUN, ...args)).toMatchObject({ ok: false });
    }
    expect(await call(APPEARANCE_SET, "sepia")).toMatchObject({ ok: false });
    expect(await call(APPEARANCE_GET, "extra")).toMatchObject({ ok: false });
    expect(window.close).not.toHaveBeenCalled();
    expect(quit).not.toHaveBeenCalled();
    expect(appearance.set).not.toHaveBeenCalled();
    remove();
    expect(handlers.size).toBe(0);
  });

  it("runs actions, and refuses the dev ones when packaged", async () => {
    const { call, window, contents, quit } = rig(true);
    for (const id of ["close", "toggle-maximize", "undo", "zoom-in", "quit"]) expect(await call(WINDOW_RUN, id)).toMatchObject({ ok: true });
    expect(window.close).toHaveBeenCalled();
    expect(window.unmaximize).toHaveBeenCalled();
    expect(window.maximize).not.toHaveBeenCalled();
    expect(contents.undo).toHaveBeenCalled();
    expect(contents.setZoomLevel).toHaveBeenCalledWith(1.5);
    expect(quit).toHaveBeenCalled();
    expect(await call(WINDOW_RUN, "reload")).toMatchObject({ ok: false });
    expect(contents.reload).not.toHaveBeenCalled();
    expect(await call(WINDOW_STATE)).toEqual({ ok: true, value: { maximized: true, fullscreen: false, focused: true } });
  });
});

describe("shell host", () => {
  const bridge = (platform: NodeJS.Platform) =>
    ({ window: { platform, run: vi.fn().mockResolvedValue({ ok: false, message: "Refused." }) } }) as unknown as Bridge;

  it("shows shortcuts as each system writes them", () => {
    expect(shortcutLabel("CmdOrCtrl+Shift+Z", false)).toBe("Ctrl+Shift+Z");
    expect(shortcutLabel("CmdOrCtrl+Shift+Z", true)).toBe("⇧⌘Z");
    expect(shortcutLabel("CmdOrCtrl+Plus", false)).toBe("Ctrl++");
    const linux = createShellHost(bridge("linux"));
    expect(linux.nativeButtons).toBe(false);
    expect(linux.menu.flat().find((entry) => entry.id === "undo")).toEqual({ id: "undo", label: "Undo", shortcut: "Ctrl+Z" });
    expect(createShellHost(bridge("darwin")).menu.flat()[0]?.shortcut).toBe("⌘Z");
  });

  it("throws what main answers", async () => {
    await expect(createShellHost(bridge("linux")).run("minimize")).rejects.toThrow("Refused.");
  });
});
