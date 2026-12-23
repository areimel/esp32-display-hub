import type { Platform } from "../ports.ts";
import { DeviceLink } from "../protocol/link.ts";

export const CONNECT_MS = 10_000;

/** Rejects with `message` if `work` takes too long. `late` tidies up a result nobody waits for. */
export function withTimeout<T>(work: Promise<T>, ms: number, message: string, late?: (value: T) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    let expired = false;
    const timer = setTimeout(() => {
      expired = true;
      reject(new Error(message));
    }, ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        if (expired) late?.(value);
        else resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** A link wrapped around the socket as soon as it opens, so the display's hello is not missed. */
export function openLink(platform: Pick<Platform, "connect">, host: string, port: number): Promise<DeviceLink> {
  return withTimeout(
    platform.connect(host, port).then((socket) => new DeviceLink(socket)),
    CONNECT_MS,
    "Could not reach the display",
    (link) => link.close(),
  );
}
