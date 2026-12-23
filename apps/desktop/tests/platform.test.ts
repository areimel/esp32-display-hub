import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it, vi } from "vitest";
import { WebSocketServer } from "ws";
import { createFetchText } from "../electron/platform/fetchText.ts";
import { connectSocket } from "../electron/platform/socket.ts";

async function serving(body: string, status: number, run: (url: string) => Promise<void>): Promise<void> {
  const server = createServer((_request, response) => response.writeHead(status).end(body)).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  } finally {
    server.close();
  }
}

describe("fetchText", () => {
  it("reads text, and refuses other protocols, errors, and large answers", async () => {
    await expect(createFetchText(fetch)("file:///etc/passwd")).rejects.toThrow("http");
    await serving("héllo", 200, async (url) => {
      expect(await createFetchText(fetch)(url)).toBe("héllo");
      await expect(createFetchText(fetch, { limit: 3 })(url)).rejects.toThrow("too large");
      await expect(createFetchText(fetch)(url, { signal: AbortSignal.abort() })).rejects.toThrow();
    });
    await serving("no", 404, async (url) => {
      await expect(createFetchText(fetch)(url)).rejects.toThrow("404");
    });
  });
});

describe("display socket", () => {
  it("keeps a greeting sent before the handler is attached, and closes once", async () => {
    const server = new WebSocketServer({ port: 0, host: "127.0.0.1", path: "/ws" });
    await new Promise((resolve) => server.once("listening", resolve));
    server.on("connection", (link) => link.send("hello"));
    const socket = await connectSocket("127.0.0.1", (server.address() as AddressInfo).port);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const messages = vi.fn();
    socket.onMessage = messages;
    expect(messages).toHaveBeenCalledWith("hello");
    const closed = vi.fn();
    socket.onClose = closed;
    socket.close();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledOnce());
    server.close();
  });

  it("rejects when nothing answers", async () => {
    await expect(connectSocket("127.0.0.1", 1)).rejects.toThrow("Could not reach");
  });
});
