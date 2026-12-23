import { visible } from "./safe.ts";
import type { HubApi } from "@display-hub/core";
import { connect } from "node:net";
import type { BoardSetup } from "../electron/setup/types.ts";
import { MAX_REQUEST, type HostApi, type Line } from "../electron/cli/wire.ts";

/** The app cannot be reached: exit code 3. */
export class Unreachable extends Error {}

export const NOT_RUNNING = "Cannot reach Display Hub. It is not running, or the command line is off (Settings > Command line).";
const HUNG_UP = "Display Hub hung up before answering. It may have quit, or the command line was turned off.";

export type RemoteHub = Omit<HubApi, "subscribe">;

export interface Client {
  /** One request. `onEvent` sees the lines that arrive before the reply, such as progress. */
  call(method: string, args?: unknown[], onEvent?: (event: unknown) => void): Promise<unknown>;
  hub: RemoteHub;
  host: HostApi;
  /** The long ones (backup, flash, wifi) report progress: use `call` for those. */
  setup: BoardSetup;
}

export function createClient(path: string): Client {
  const call: Client["call"] = (method, args = [], onEvent) => new Promise((resolve, reject) => {
    const request = `${JSON.stringify({ method, args })}\n`;
    if (Buffer.byteLength(request) > MAX_REQUEST) return reject(new Error("That is too large to send. Use a smaller file."));
    const socket = connect(path, () => socket.write(request));
    let parts: string[] = [];
    let settled = false;
    const settle = (done: () => void): void => {
      if (settled) return;
      settled = true;
      socket.destroy();
      done();
    };
    const read = (text: string): void => {
      const line = JSON.parse(text) as Line;
      if ("event" in line) onEvent?.(line.event);
      else settle(() => (line.ok ? resolve(line.value) : reject(new Error(visible(line.message)))));
    };
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => {
      const [first = "", ...rest] = chunk.split("\n");
      parts.push(first);
      try {
        for (const next of rest) {
          if (settled) return;
          read(parts.join(""));
          parts = [next];
        }
      } catch (error) {
        settle(() => reject(error));
      }
    });
    socket.on("error", (error: NodeJS.ErrnoException) => {
      const absent = error.code === "ENOENT" || error.code === "ECONNREFUSED";
      settle(() => reject(new Unreachable(absent ? NOT_RUNNING : `Cannot reach Display Hub: ${error.message}`)));
    });
    socket.on("close", () => settle(() => reject(new Unreachable(HUNG_UP))));
  });
  const remote = <T>(): T =>
    new Proxy({}, { get: (_, method: string) => (...args: unknown[]) => call(method, args) }) as T;
  return { call, hub: remote<RemoteHub>(), host: remote<HostApi>(), setup: remote<BoardSetup>() };
}
