import { request } from "node:http";
import { describe, expect, it } from "vitest";
import { startWeb } from "../src/web/server.ts";
import { Client, startDisplay, TOKEN } from "./client.ts";

describe("demo page", () => {
  it("presses buttons, and refuses other hosts and plain form posts", async () => {
    const display = await startDisplay({ token: TOKEN });
    const app = await Client.authed(display);
    const server = await startWeb([display], 0);
    const address = server.address() as { port: number };
    const url = `http://127.0.0.1:${address.port}`;
    const body = JSON.stringify({ id: display.id, button: 1, gesture: "long" });
    try {
      expect((await fetch(`${url}/press`, { method: "POST", body })).status).toBe(415);
      const foreign = await new Promise<number>((resolve) => {
        request(url, { headers: { host: "evil.example" } }, (response) => resolve(response.statusCode!)).end();
      });
      expect(foreign).toBe(403);
      const press = await fetch(`${url}/press`, { method: "POST", headers: { "content-type": "application/json" }, body });
      expect(press.status).toBe(204);
      expect(await app.next()).toEqual({ t: "button", i: 1, g: "long" });
      expect((await fetch(url)).headers.get("content-type")).toContain("text/html");
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});
