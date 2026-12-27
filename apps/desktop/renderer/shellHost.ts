import type { ShellHost } from "@/app/shellHost";
import type { Bridge } from "../electron/ipc/channels.ts";
import { menuGroups, windowActions, type WindowAction, type WindowState } from "../electron/ipc/windowActions.ts";
import { unwrap } from "./unwrap.ts";
import type { AppearanceMode } from "../electron/appearance.ts";

/** An Electron accelerator as people read it: "Ctrl+Shift+Z", or "⇧⌘Z" on a Mac. */
export function shortcutLabel(accelerator: string, mac: boolean): string {
  const keys = accelerator.split("+").map((key) => (key === "Plus" ? "+" : key));
  if (!mac) return keys.map((key) => (key === "CmdOrCtrl" ? "Ctrl" : key)).join("+");
  const command = keys.includes("CmdOrCtrl") ? "⌘" : "";
  const shift = keys.includes("Shift") ? "⇧" : "";
  return shift + command + keys.filter((key) => key !== "CmdOrCtrl" && key !== "Shift").join("");
}

/** The studio's title bar and app menu, over the preload bridge. */
export function createShellHost(bridge: Bridge): ShellHost {
  const { window: host } = bridge;
  const mac = host.platform === "darwin";
  return {
    nativeButtons: mac,
    menu: menuGroups(import.meta.env.DEV).map((group) => group.map((id) => {
      const { label, accelerator }: { label: string; accelerator?: string } = windowActions[id];
      return { id, label, ...(accelerator ? { shortcut: shortcutLabel(accelerator, mac) } : {}) };
    })),
    // Main checks the id; anything it does not know is refused.
    run: async (id) => { await unwrap(host.run(id as WindowAction)); },
    windowState: () => unwrap<WindowState>(host.state()),
    onWindowState: (listener) => host.onState(listener),
    appearance: {
      initial: null,
      load: () => unwrap<AppearanceMode>(host.appearance()),
      save: async (mode) => { await unwrap(host.setAppearance(mode)); },
    },
  };
}
