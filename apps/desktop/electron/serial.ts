import { ipcMain, session, type BrowserWindow } from "electron";
import { fromStudio } from "./ipc/bridge.ts";
import { SERIAL_CHOOSE, SERIAL_PORTS, type SerialChoice } from "./ipc/channels.ts";
import { portLabel } from "./serialLabel.ts";

/**
 * Web Serial for the WiFi setup panel. Chromium has no port chooser of its own inside Electron,
 * so the list goes to the studio and its answer comes back here. Every other permission is refused.
 */
export function registerSerial(studio: () => BrowserWindow | null, origin: string): void {
  const ses = session.defaultSession;
  const ours = (from: string): boolean => from === origin || from === `${origin}/`;
  ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler((contents, permission, from) => permission === "serial" && contents === studio()?.webContents && ours(from));
  ses.setDevicePermissionHandler((details) => details.deviceType === "serial" && ours(details.origin));

  const ports = new Map<string, SerialChoice>();
  let answer: ((portId: string) => void) | null = null;
  const publish = (list: SerialChoice[] | null): void => studio()?.webContents.send(SERIAL_PORTS, list);
  const finish = (portId: string): void => {
    const callback = answer;
    answer = null;
    publish(null);
    callback?.(portId);
  };
  const add = (port: Electron.SerialPort): void => void ports.set(port.portId, { portId: port.portId, label: portLabel(port) });

  ses.on("select-serial-port", (event, list, contents, callback) => {
    event.preventDefault();
    if (contents !== studio()?.webContents) return callback("");
    answer?.("");
    answer = callback;
    ports.clear();
    list.forEach(add);
    publish([...ports.values()]);
  });
  ses.on("serial-port-added", (_event, port) => { if (answer) { add(port); publish([...ports.values()]); } });
  ses.on("serial-port-removed", (_event, port) => { if (answer && ports.delete(port.portId)) publish([...ports.values()]); });

  ipcMain.on(SERIAL_CHOOSE, (event, portId: unknown) => {
    if (!fromStudio(event, studio(), origin)) return;
    finish(typeof portId === "string" && ports.has(portId) ? portId : "");
  });
}
