/** What the title bar, the app menu and the keyboard can ask of the window. No imports from Electron or Node. */
export interface WindowState { maximized: boolean; fullscreen: boolean; focused: boolean }

interface Action { label: string; accelerator?: string }

/** Accelerators are written as Electron reads them. */
export const windowActions = {
  "minimize": { label: "Minimize", accelerator: "CmdOrCtrl+M" },
  "toggle-maximize": { label: "Maximize" },
  "close": { label: "Close window", accelerator: "CmdOrCtrl+W" },
  "undo": { label: "Undo", accelerator: "CmdOrCtrl+Z" },
  "redo": { label: "Redo", accelerator: "CmdOrCtrl+Shift+Z" },
  "cut": { label: "Cut", accelerator: "CmdOrCtrl+X" },
  "copy": { label: "Copy", accelerator: "CmdOrCtrl+C" },
  "paste": { label: "Paste", accelerator: "CmdOrCtrl+V" },
  "select-all": { label: "Select all", accelerator: "CmdOrCtrl+A" },
  "zoom-in": { label: "Zoom in", accelerator: "CmdOrCtrl+Plus" },
  "zoom-out": { label: "Zoom out", accelerator: "CmdOrCtrl+-" },
  "zoom-reset": { label: "Actual size", accelerator: "CmdOrCtrl+0" },
  "toggle-fullscreen": { label: "Full screen", accelerator: "F11" },
  "reload": { label: "Reload", accelerator: "CmdOrCtrl+R" },
  "toggle-devtools": { label: "Developer tools", accelerator: "CmdOrCtrl+Shift+I" },
  "quit": { label: "Quit", accelerator: "CmdOrCtrl+Q" },
} as const satisfies Record<string, Action>;
export type WindowAction = keyof typeof windowActions;
export const windowActionIds = Object.keys(windowActions) as [WindowAction, ...WindowAction[]];

const devOnly: readonly WindowAction[] = ["reload", "toggle-devtools"];
/** Reload and developer tools are for a checkout, never the packaged app. */
export const actionAllowed = (action: WindowAction, packaged: boolean): boolean => !(packaged && devOnly.includes(action));

/** The app menu, in groups. The native menu and the one in the title bar are both built from this. */
export const menuGroups = (dev: boolean): WindowAction[][] => [
  ["undo", "redo", "cut", "copy", "paste", "select-all"],
  ["zoom-in", "zoom-out", "zoom-reset", "toggle-fullscreen"],
  ...(dev ? [["reload", "toggle-devtools"] satisfies WindowAction[]] : []),
  ["quit"],
];
