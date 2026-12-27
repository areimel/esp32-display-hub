import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeHandover } from "../electron/setup/handover.ts";
import { NOT_JOINED, waitForNetwork } from "../renderer/setup/wifi.ts";

/** A board that reaches `states` one poll at a time; a missing one is a poll that fails. */
const board = vi.hoisted(() => ({ states: [] as (number | null)[], polls: 0, closed: 0, silent: false }));
vi.mock("@improv-wifi/serial-sdk/dist/serial.js", () => ({
  ImprovSerial: class {
    state = 2; // ready, not on a network
    async initialize() {
      if (board.silent) throw new Error("Improv Wi-Fi Serial not detected");
      return { name: "Display Hub" };
    }
    async requestCurrentState() {
      board.polls++;
      const next = board.states.length > 1 ? board.states.shift() : board.states[0];
      if (next === null) throw new Error("Error fetching current state: TIMEOUT");
      this.state = next ?? this.state;
    }
    async close() {}
  },
}));

const vectors = JSON.parse(readFileSync(new URL("../../../firmware/test/wifi-handover-vectors.json", import.meta.url), "utf8")) as {
  valid: { name: string; ssid: string; password: string; hex: string }[];
};

describe("the WiFi handover sector", () => {
  it.each(vectors.valid)("matches the firmware's vector: $name", ({ ssid, password, hex }) => {
    const sector = Buffer.from(encodeHandover(ssid, password));
    expect(sector).toHaveLength(4096);
    expect(sector.subarray(0, hex.length / 2).toString("hex")).toBe(hex);
    expect(sector.subarray(hex.length / 2).every((byte) => byte === 0xff)).toBe(true);
  });
});

describe("waiting for a board to join", () => {
  const port = { open: async () => {}, close: async () => void board.closed++ } as unknown as SerialPort;
  beforeEach(() => {
    Object.assign(board, { states: [], polls: 0, closed: 0, silent: false });
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());
  const wait = async () => {
    const result = waitForNetwork(port).then(() => "joined", (error: Error) => error.message);
    await vi.advanceTimersByTimeAsync(40_000);
    return result;
  };

  it("asks until the board says it is on the network, past a failed poll", async () => {
    board.states = [2, null, 3, 4];
    expect(await wait()).toBe("joined");
    expect([board.polls, board.closed]).toEqual([4, 1]);
  });
  it("gives up after half a minute", async () => {
    board.states = [2];
    expect(await wait()).toBe(NOT_JOINED);
    expect(board.polls).toBeGreaterThan(20);
    expect(board.polls).toBeLessThanOrEqual(30);
    expect(board.closed).toBe(1);
  });
  it("closes the port when nothing answers", async () => {
    board.silent = true;
    expect(await wait()).toContain("not detected");
    expect(board.closed).toBe(1);
  });
});
