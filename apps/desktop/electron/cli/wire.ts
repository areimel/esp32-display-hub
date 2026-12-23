import type { Panel, Screen } from "@display-hub/core";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { Reply } from "../ipc/channels.ts";

/**
 * What the app and `dhub` agree on. One request per connection, as a line of JSON. The app answers
 * with any number of `{ event }` lines and then one Reply, and closes. No Electron imports: the
 * command line runs without it.
 */
export interface Request { method: string; args: unknown[] }
export type Line = { event: unknown } | Reply;

/** Room for a large photo as base64. */
export const MAX_REQUEST = 48 * 1024 * 1024;

export type Access = "read" | "full";

/** What the app does for the command line that the studio does in its own page. */
export interface HostApi {
  info(): Promise<{ version: string; access: Access }>;
  /** Shows the studio window. */
  open(): Promise<void>;
  /** A PNG, as base64, of the exact pixels a panel would show with the current settings and data. */
  preview(screen: Screen, panel: Panel): Promise<string>;
  /** Turns a picture file (base64) into a data URL small enough to keep in a screen. */
  importPicture(file: string): Promise<string>;
}

// Board setup calls (../setup/types.ts) are answered too; the long ones send Progress events first.

/** Streams the hub state after every change until the caller hangs up. */
export const WATCH = "watch";

/** The folder Electron calls userData, worked out without Electron. */
export function dataDir(env: NodeJS.ProcessEnv = process.env): string {
  const chosen = env["DISPLAY_HUB_DATA_DIR"];
  return chosen ? resolve(chosen) : join(env["XDG_CONFIG_HOME"] || join(homedir(), ".config"), "Display Hub");
}

export const socketPath = (dir: string): string => join(dir, "cli.sock");
