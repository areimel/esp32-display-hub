import type { Socket } from "@display-hub/core";
import WebSocket from "ws";
import { WS_PATH } from "@display-hub/core";

export const CONNECT_TIMEOUT_MS = 5000;

/**
 * A display says hello as soon as the link opens, possibly before the caller has had a turn to
 * attach its handlers. Messages and the close reason are held until it does.
 */
function wrap(ws: WebSocket): Socket {
  let message: Socket["onMessage"] | null = null;
  let close: Socket["onClose"] | null = null;
  let closed: string | null = null;
  let failure = "";
  const held: string[] = [];

  ws.on("message", (data, binary) => {
    if (binary) return;
    const text = data.toString();
    if (message) message(text);
    else held.push(text);
  });
  ws.on("error", (error) => { failure = error.message; });
  ws.on("close", (code, reason) => {
    closed = failure || reason.toString() || `closed (${code})`;
    close?.(closed);
  });

  return {
    send: (data) => ws.send(data),
    close: () => ws.close(),
    get onMessage() { return message ?? (() => undefined); },
    set onMessage(handler) {
      message = handler;
      for (const text of held.splice(0)) handler(text);
    },
    get onClose() { return close ?? (() => undefined); },
    set onClose(handler) {
      close = handler;
      if (closed !== null) handler(closed);
    },
  };
}

/** A host name or IP address and nothing else: anyone on the network can announce a service. */
export const HOST_PATTERN = /^[A-Za-z0-9._:\[\]-]{1,253}$/;

/** Every connection goes through here, whether its address was found, typed or saved. Throws on anything else. */
export function deviceUrl(host: string, port: number): string {
  if (!HOST_PATTERN.test(host)) throw new Error("not a host name or IP address");
  const name = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
  return `ws://${name}:${port}${WS_PATH}`;
}

export function connectSocket(host: string, port: number, timeoutMs = CONNECT_TIMEOUT_MS): Promise<Socket> {
  return new Promise((resolve, reject) => {
    let ws: WebSocket;
    try {
      // Displays send small JSON only; anything large is not a display.
      ws = new WebSocket(deviceUrl(host, port), { handshakeTimeout: timeoutMs, maxPayload: 64 * 1024, perMessageDeflate: false });
    } catch {
      reject(new Error(`"${host}" is not a usable address.`));
      return;
    }
    const socket = wrap(ws);
    const fail = (error: Error): void => reject(new Error(`Could not reach ${host}:${port} (${error.message}).`));
    ws.once("error", fail);
    ws.once("open", () => {
      ws.off("error", fail);
      resolve(socket);
    });
  });
}
