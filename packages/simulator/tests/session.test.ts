import { once } from "node:events";
import { WebSocket } from "ws";
import { describe, expect, it } from "vitest";
import { Client, startDisplay, TOKEN } from "./client.ts";

const greet = async (options: Parameters<typeof startDisplay>[0] = {}) => {
  const display = await startDisplay({ code: "004217", ...options });
  const client = await Client.open(display);
  const hello = await client.next();
  return { display, client, hello };
};

describe("pairing", () => {
  it("greets, shows a code and stores a token", async () => {
    const { display, client, hello } = await greet();
    expect(hello).toMatchObject({ t: "hello", v: 1, id: display.id, paired: false, maxStrip: 8192, w: 32 });
    client.send({ t: "pair" });
    expect(await client.next()).toEqual({ t: "pairing", expires: 60 });
    expect(display.state.pairingCode).toBe("004217");
    client.send({ t: "code", code: "004217" });
    const paired = await client.next();
    expect(paired).toEqual({ t: "paired", token: display.token });
    expect(display.token).toMatch(/^[0-9a-f]{32}$/);
    expect(await client.next()).toEqual({ t: "ready" });
    expect(await client.next()).toMatchObject({ t: "status", battery: -1 });
    expect(display.state).toMatchObject({ paired: true, connected: true, pairingCode: null });
  });

  it("ends the attempt after three wrong codes", async () => {
    const { display, client } = await greet();
    client.send({ t: "pair" });
    await client.next();
    for (let i = 0; i < 3; i++) {
      client.send({ t: "code", code: "000000" });
      expect(await client.next()).toEqual({ t: "denied", reason: "code" });
    }
    expect(display.state.pairingCode).toBeNull();
    client.send({ t: "code", code: "004217" });
    expect(await client.next()).toEqual({ t: "denied", reason: "expired" });
    expect(display.token).toBeNull();
    client.send({ t: "pair" });
    expect(await client.next()).toEqual({ t: "denied", reason: "busy" });
  });

  it("counts wrong codes across attempts", async () => {
    const { client } = await greet();
    for (let i = 0; i < 3; i++) {
      client.send({ t: "pair" });
      expect(await client.next()).toMatchObject({ t: "pairing" });
      client.send({ t: "code", code: "000000" });
      expect(await client.next()).toEqual({ t: "denied", reason: "code" });
    }
    client.send({ t: "pair" });
    expect(await client.next()).toEqual({ t: "denied", reason: "busy" });
  });

  it("refuses web pages", async () => {
    const display = await startDisplay();
    const socket = new WebSocket(`ws://127.0.0.1:${display.port}/ws`, { origin: "https://example.com" });
    await expect(once(socket, "open")).rejects.toThrow("401");
  });

  it("expires the code", async () => {
    const { display, client } = await greet({ pairingMs: 30 });
    client.send({ t: "pair" });
    await client.next();
    expect(await client.next()).toEqual({ t: "denied", reason: "expired" });
    expect(display.state.pairingCode).toBeNull();
  });

  it("ends the attempt when its link closes", async () => {
    const { display, client } = await greet();
    client.send({ t: "pair" });
    await client.next();
    const gone = new Promise<void>((resolve) => display.once("code", () => resolve()));
    client.socket.close();
    await gone;
    expect(display.state.pairingCode).toBeNull();
  });

  it("refuses to pair twice", async () => {
    const { client, hello } = await greet({ token: TOKEN });
    expect(hello).toMatchObject({ paired: true });
    client.send({ t: "pair" });
    expect(await client.next()).toEqual({ t: "denied", reason: "paired" });
  });
});

describe("authenticated link", () => {
  it("rejects a wrong token and unauthenticated requests", async () => {
    const { display, client } = await greet({ token: TOKEN });
    client.send({ t: "auth", token: "nope" });
    expect(await client.next()).toEqual({ t: "denied", reason: "token" });
    client.send({ t: "identify" });
    expect(await client.next()).toEqual({ t: "denied", reason: "auth" });
    client.strip(0, 32, 0xffff);
    expect(await client.next()).toEqual({ t: "denied", reason: "auth" });
    expect(display.snapshot().frames).toBe(0);
    expect(await client.quiet()).toEqual({ t: "pong" });
  });

  it("lets the newest app win", async () => {
    const display = await startDisplay({ token: TOKEN });
    const older = await Client.authed(display);
    const newer = await Client.authed(display);
    await older.closed;
    expect(display.press(1, "double")).toBe(true);
    expect(await newer.next()).toEqual({ t: "button", i: 1, g: "double" });
  });

  it("sends status regularly, applies brightness and identify", async () => {
    const display = await startDisplay({ token: TOKEN, statusMs: 20, battery: true });
    const client = await Client.authed(display);
    expect(await client.next()).toMatchObject({ t: "status", battery: 87 });
    client.send({ t: "brightness", value: 9 });
    client.send({ t: "identify" });
    while ((await client.quiet()).t !== "pong");
    expect(display.state).toMatchObject({ brightness: 9, identifying: true });
  });

  it("forgets the app on unpair", async () => {
    const display = await startDisplay({ token: TOKEN });
    const client = await Client.authed(display);
    client.send({ t: "unpair" });
    await client.closed;
    expect(display.state).toMatchObject({ paired: false, connected: false });
    expect(display.press(0, "single")).toBe(false);
    expect(() => display.press(2, "single")).toThrow(RangeError);
  });
});
