import { ipcMain } from "electron";
import { z } from "zod";
import { appearanceSchema, type Appearance, type AppearanceMode } from "../appearance.ts";
import { runWindowAction, windowState, type ControlHost } from "../windowControl.ts";
import { fromStudio } from "./bridge.ts";
import { APPEARANCE_GET, APPEARANCE_SET, WINDOW_RUN, WINDOW_STATE } from "./channels.ts";
import { callChecked } from "./methods.ts";
import { windowActionIds, type WindowAction } from "./windowActions.ts";

const checks = {
  run: z.tuple([z.enum(windowActionIds)]),
  state: z.tuple([]),
  appearance: z.tuple([]),
  setAppearance: z.tuple([appearanceSchema]),
};
const channels: [string, keyof typeof checks][] =
  [[WINDOW_RUN, "run"], [WINDOW_STATE, "state"], [APPEARANCE_GET, "appearance"], [APPEARANCE_SET, "setAppearance"]];

interface Options extends ControlHost {
  origin: string;
  appearance: Appearance;
}

/** Lets the studio window, and nothing else, work its own title bar. The returned function removes the handlers. */
export function registerWindowBridge({ origin, appearance, ...host }: Options): () => void {
  const actions = {
    run: (action: WindowAction) => runWindowAction(action, host),
    state: () => windowState(host.window()!), // fromStudio has seen the window
    appearance: () => appearance.get(),
    setAppearance: (mode: AppearanceMode) => appearance.set(mode),
  };
  for (const [channel, name] of channels) {
    ipcMain.handle(channel, (event, ...args: unknown[]) =>
      fromStudio(event, host.window(), origin) ? callChecked(checks, actions, name, args) : { ok: false, message: "Refused." });
  }
  return () => {
    for (const [channel] of channels) ipcMain.removeHandler(channel);
  };
}
