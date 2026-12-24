import type { HubApi } from "@display-hub/core";
import { rmSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import type { Setup } from "../setup/index.ts";
import { answer } from "./calls.ts";
import { MAX_REQUEST, WATCH, type Access, type HostApi, type Line } from "./wire.ts";

/** Calls that take a while and report how far they are. */
const JOBS = new Set<string>(["backup", "flash", "wifi"] satisfies (keyof Setup)[]);

interface Options { path: string; hub: HubApi; host: HostApi; setup: Omit<Setup, "current">; access: () => Access }

/** Answers `dhub` on a Unix socket only this user can open. */
export function createCliServer({ path, hub, host, setup, access }: Options) {
  let server: Server | null = null;
  const sockets = new Set<Socket>();

  const handle = async (socket: Socket, text: string): Promise<void> => {
    const send = (line: Line): void => { if (socket.writable) socket.write(`${JSON.stringify(line)}\n`); };
    let request: { method?: unknown; args?: unknown } | null;
    try {
      request = JSON.parse(text);
    } catch {
      request = null;
    }
    if (request?.method === WATCH) {
      // Subscribed first: a change while the first state is on its way must not be missed.
      const stop = hub.subscribe((state) => send({ event: state }));
      socket.once("close", stop);
      send({ event: await hub.getState() });
      return;
    }
    // Only the caller doing the work follows it. Hanging up does not stop it: a half-written board is worse.
    const follows = JOBS.has(request?.method as string);
    const stop = follows ? setup.onProgress((progress) => { if (progress) send({ event: progress }); }) : undefined;
    try {
      send(await answer({ hub, host, setup }, access(), request?.method, request?.args));
    } finally {
      stop?.();
    }
    socket.end();
  };

  const accept = (socket: Socket): void => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => socket.destroy());
    const parts: Buffer[] = [];
    let size = 0;
    const read = (chunk: Buffer): void => {
      const end = chunk.indexOf(10);
      parts.push(end < 0 ? chunk : chunk.subarray(0, end));
      size += chunk.length;
      if (size > MAX_REQUEST) return void socket.destroy();
      if (end < 0) return;
      socket.off("data", read);
      socket.resume(); // so that a hang-up is still noticed
      handle(socket, Buffer.concat(parts).toString("utf8")).catch(() => socket.destroy());
    };
    socket.on("data", read);
  };

  return {
    get running() {
      return server !== null;
    },
    start(): Promise<void> {
      if (server) return Promise.resolve();
      // Linux allows 107 bytes; a longer path would fail with a message nobody can act on.
      if (Buffer.byteLength(path) > 107) return Promise.reject(new Error("The data folder's path is too long for the command line."));
      // Left by a crash: only one copy of the app runs per data folder, so nobody is behind it.
      rmSync(path, { force: true });
      const next = createServer(accept);
      return new Promise((resolve, reject) => {
        next.once("error", reject);
        next.once("listening", () => {
          server = next;
          resolve();
        });
        // The file is created inside listen(): private from the start, not a moment later.
        const mask = process.umask(0o177);
        try {
          next.listen(path);
        } finally {
          process.umask(mask);
        }
      });
    },
    /** Hangs up on everyone, so turning it off takes effect at once. */
    stop(): Promise<void> {
      const old = server;
      server = null;
      for (const socket of sockets) socket.destroy();
      return new Promise((resolve) => (old ? old.close(() => resolve()) : resolve()));
    },
  };
}
