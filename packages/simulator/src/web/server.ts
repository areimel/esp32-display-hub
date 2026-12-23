import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { gestures, type GestureName } from "@display-hub/core";
import type { VirtualDisplay } from "../display.ts";
import { toPng } from "../png.ts";

const files: Record<string, [name: string, type: string]> = {
  "/": ["page.html", "text/html; charset=utf-8"],
  "/page.js": ["page.js", "text/javascript; charset=utf-8"],
};

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  let body = "";
  for await (const part of request) {
    body += part;
    if (body.length > 1024) throw new Error("body too large");
  }
  return JSON.parse(body) as Record<string, unknown>;
}

async function control(displays: VirtualDisplay[], request: IncomingMessage, response: ServerResponse): Promise<void> {
  // Requiring JSON makes other sites' pages fail the browser's preflight.
  if (request.headers["content-type"] !== "application/json") return void response.writeHead(415).end();
  const body = await readJson(request);
  const display = displays.find((d) => d.id === body.id);
  if (!display) return void response.writeHead(404).end();
  if (request.url === "/reset") display.reset();
  else display.press(Number(body.button), gestures.find((g) => g === body.gesture) ?? ("single" satisfies GestureName));
  response.writeHead(204).end();
}

/** Server-sent events: each display's state and picture, now and on every change. */
function stream(displays: VirtualDisplay[], response: ServerResponse): void {
  response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
  const send = (event: string, data: unknown) => response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const unsubscribe = displays.map((display) => {
    const state = () => send("state", display.state);
    const frame = () => send("frame", { id: display.id, png: toPng(display.snapshot()).toString("base64") });
    display.on("state", state).on("frame", frame);
    state();
    frame();
    return () => display.off("state", state).off("frame", frame);
  });
  response.on("close", () => unsubscribe.forEach((off) => off()));
}

/** The demo page, on the loopback interface only: it shows pairing codes. */
export async function startWeb(displays: VirtualDisplay[], port: number): Promise<Server> {
  const server = createServer((request, response) => {
    void (async () => {
      // A rebound DNS name would otherwise let a remote page read the codes.
      const host = request.headers.host?.replace(/:\d+$/, "");
      if (host !== "127.0.0.1" && host !== "localhost") return void response.writeHead(403).end();
      if (request.method === "POST" && (request.url === "/press" || request.url === "/reset")) return control(displays, request, response);
      if (request.url === "/events") return stream(displays, response);
      const file = files[request.url ?? ""];
      if (!file) return void response.writeHead(404).end();
      response.writeHead(200, { "content-type": file[1] }).end(await readFile(new URL(file[0], import.meta.url)));
    })().catch(() => {
      if (!response.headersSent) response.writeHead(400);
      response.end();
    });
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return server;
}
