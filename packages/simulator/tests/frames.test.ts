import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { DeviceLink, type Socket } from "@display-hub/core";
import { WebSocket } from "ws";
import { toPng } from "../src/png.ts";
import { presetId, presets } from "../src/presets.ts";
import { Client, startDisplay, TOKEN } from "./client.ts";

const RED = 0xf800;
const BLUE = 0x001f;

const setup = async (options = {}) => {
  const display = await startDisplay({ token: TOKEN, ...options });
  const client = await Client.authed(display);
  const faults: string[] = [];
  display.on("fault", (message) => faults.push(message));
  const pixel = (y: number) => [...display.snapshot().rgba.slice(y * 32 * 4, y * 32 * 4 + 4)];
  return { display, client, faults, pixel };
};

describe("frames", () => {
  it("reassembles strips, then takes partial updates", async () => {
    const { client, display, faults, pixel } = await setup();
    client.strip(0, 16, RED, { last: false });
    client.strip(16, 16, BLUE);
    expect(await client.next()).toEqual({ t: "shown", seq: 1 });
    expect([pixel(0), pixel(31)]).toEqual([[255, 0, 0, 255], [0, 0, 255, 255]]);
    client.strip(4, 1, BLUE, { seq: 2 });
    expect(await client.next()).toEqual({ t: "shown", seq: 2 });
    expect([pixel(3), pixel(4)]).toEqual([[255, 0, 0, 255], [0, 0, 255, 255]]);
    expect(display.snapshot().frames).toBe(2);
    expect(faults).toEqual([]);
  });

  it("flags an incomplete first frame, per connection", async () => {
    const { client, display, faults } = await setup();
    client.strip(0, 8, RED);
    expect(await client.next()).toEqual({ t: "error", msg: "frame: first frame left 24 rows unwritten" });
    expect(await client.next()).toEqual({ t: "shown", seq: 1 });
    const again = await Client.authed(display);
    again.strip(0, 1, RED);
    expect(await again.next()).toMatchObject({ t: "error" });
    expect(faults).toHaveLength(2);
  });

  it("drops bad strips", async () => {
    const { client, display } = await setup();
    const bad = [new Uint8Array(3), new Uint8Array(9000), new Uint8Array([1, 1, 0, 0, 31, 0, 2, 0, 0])];
    for (const bytes of bad) {
      client.socket.send(bytes);
      expect(await client.next()).toMatchObject({ t: "error" });
    }
    expect(await client.quiet()).toEqual({ t: "pong" });
    expect(display.snapshot().frames).toBe(0);
  });

  it("delays shown", async () => {
    const { client } = await setup({ shownDelayMs: 40 });
    client.strip(0, 32, RED);
    expect(await client.quiet()).toEqual({ t: "pong" });
    expect(await client.next()).toEqual({ t: "shown", seq: 1 });
  });

  it("writes a PNG of the picture", async () => {
    const { client, display } = await setup();
    client.strip(0, 32, RED);
    await client.next();
    const png = toPng(display.snapshot());
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    const raw = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
    expect(raw).toHaveLength((32 * 4 + 1) * 32);
    expect([...raw.subarray(0, 5)]).toEqual([0, 255, 0, 0, 255]);
  });
});

/** The real app side from core, over a real socket. */
async function connect(port: number): Promise<DeviceLink> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const socket: Socket = { send: (data) => ws.send(data), close: () => ws.close(), onMessage: () => {}, onClose: () => {} };
  ws.on("message", (data) => socket.onMessage(String(data)));
  ws.on("close", () => socket.onClose("closed"));
  const link = new DeviceLink(socket);
  await link.waitHello();
  return link;
}

describe("with the app's DeviceLink", () => {
  it.each(Object.keys(presets) as (keyof typeof presets)[])("pairs and shows frames on %s", async (name) => {
    const preset = presets[name];
    const display = await startDisplay({ ...preset, id: presetId(name), code: "123456" });
    const faults: string[] = [];
    display.on("fault", (message) => faults.push(message));
    const link = await connect(display.port);
    await link.startPairing();
    await link.submitCode("123456");
    const rgba = new Uint8ClampedArray(preset.panel.w * preset.panel.h * 4).fill(255);
    expect(await link.sendFrame(rgba)).toBe("shown");
    rgba.fill(0, rgba.length / 2);
    expect(await link.sendFrame(rgba)).toBe("shown");
    expect(display.snapshot().rgba.at(-4)).toBe(0);
    expect(display.snapshot().rgba[0]).toBe(255);
    expect(faults).toEqual([]);
    link.close();
  });
});
