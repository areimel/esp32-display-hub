/**
 * Preparing a board over USB: flashing it and putting it on WiFi. The studio and the command line
 * both use `BoardSetup`; the work happens in a hidden page, the only one allowed to open a port.
 * No Electron or Node imports: the pages share these shapes.
 */
export interface PortRef {
  /** Such as "ttyACM0". */
  name: string;
  /** Which USB device had that name when it was listed: names move when boards are swapped. */
  id: string;
}
export interface UsbPort extends PortRef { label: string }
export interface FirmwareBoard { id: string; label: string; chip: string; version: string }

/** `done` and `total` are bytes; both 0 while there is nothing to count. */
export interface Progress { step: "connecting" | "backup" | "erasing" | "writing" | "restarting" | "wifi"; done: number; total: number }

/** A saved network by name, or one typed in now. `remember` saves it: before an install, else once the board has joined. */
export type NetworkChoice = { saved: string } | { ssid: string; password: string; remember: boolean };
/** `network` goes onto the board with the firmware; null leaves its WiFi as it is. */
export interface FlashRequest { port: PortRef; board: string; backup: boolean; erase: boolean; network: NetworkChoice | null }
/** Whether an installed board came up on its network. Not joining does not undo the install; `message` says why. */
export type InstalledWifi = { network: string; joined: true } | { network: string; joined: false; message: string };
export interface FlashResult { board: string; version: string; backup: string | null; wifi: InstalledWifi | null }

export interface WifiRequest { port: PortRef; network: NetworkChoice }
export interface WifiResult { name: string; url: string | null }

/** Names only: no call ever returns a password. `encrypted` is false when there is no system keyring. */
export interface SavedNetworks { names: string[]; encrypted: boolean }

export interface BoardSetup {
  ports(): Promise<UsbPort[]>;
  boards(): Promise<FirmwareBoard[]>;
  /** Saves everything on the board to a file and returns its path. */
  backup(port: PortRef): Promise<string>;
  flash(request: FlashRequest): Promise<FlashResult>;
  wifi(request: WifiRequest): Promise<WifiResult>;
  /** Stops what is running. A board stopped while being written needs flashing again. */
  cancel(): Promise<void>;
  networks(): Promise<SavedNetworks>;
  saveNetwork(ssid: string, password: string): Promise<void>;
  forgetNetwork(ssid: string): Promise<void>;
}

/** One piece of work for the hidden page. It is given a port by main and never picks one. */
export type PageJob =
  | { type: "backup" }
  | { type: "flash"; chip: string; needs: number; erase: boolean; backup: boolean; parts: { offset: number; data: Uint8Array }[] }
  | { type: "wifi"; ssid: string; password: string }
  /** Waits until a board that was given a network says it is on it. */
  | { type: "joined" };
/** What the page tells main while it works. A backup arrives before anything is written. */
export type PageEvent = { type: "progress"; progress: Progress } | { type: "backup"; mac: string; data: Uint8Array };
export type PageReply = { ok: true; value: unknown } | { ok: false; message: string };
