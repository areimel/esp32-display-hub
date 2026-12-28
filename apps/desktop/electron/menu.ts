/**
 * The application menu. A frameless window does not draw it, but it is what makes the keyboard
 * shortcuts work; on macOS it is also the bar at the top of the screen.
 */
import { Menu, type MenuItemConstructorOptions } from "electron";
import { menuGroups, windowActions, type WindowAction } from "./ipc/windowActions.ts";
import { runWindowAction, type ControlHost } from "./windowControl.ts";

/** Electron's own roles keep the native clipboard behaviour. */
const roles: Partial<Record<WindowAction, MenuItemConstructorOptions["role"]>> =
  { "undo": "undo", "redo": "redo", "cut": "cut", "copy": "copy", "paste": "paste", "select-all": "selectAll" };

export function menuTemplate(mac: boolean, dev: boolean, run: (action: WindowAction) => void): MenuItemConstructorOptions[] {
  const item = (id: WindowAction): MenuItemConstructorOptions => {
    const { label, accelerator }: { label: string; accelerator?: string } = windowActions[id];
    const role = roles[id];
    return { label, ...(accelerator ? { accelerator } : {}), ...(role ? { role } : { click: () => run(id) }) };
  };
  const [edit = [], ...rest] = menuGroups(dev);
  // macOS has Quit in its own app menu.
  const view = rest.filter((group) => !group.includes("quit"))
    .flatMap((group, index) => [...(index ? [{ type: "separator" } as const] : []), ...group.map(item)]);
  // Ctrl+= is the same key as Ctrl++ without Shift, and Electron's default menu takes both.
  view.push({ ...item("zoom-in"), accelerator: "CmdOrCtrl+=", visible: false });
  const windowItems: WindowAction[] = mac ? ["minimize", "toggle-maximize", "close"] : ["minimize", "close", "quit"];
  return [
    ...(mac ? [{ role: "appMenu" } as const] : []),
    { label: "Edit", submenu: edit.map(item) },
    { label: "View", submenu: view },
    { label: "Window", submenu: windowItems.map(item) },
  ];
}

/** Before the first window, which takes the menu that is set when it is made. */
export function setAppMenu(host: ControlHost): void {
  const template = menuTemplate(process.platform === "darwin", !host.packaged, (action) => runWindowAction(action, host));
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
