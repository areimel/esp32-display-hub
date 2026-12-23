import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeStrip } from "../../src/protocol/codec.ts";
import { DeniedError, DeviceLink } from "../../src/protocol/link.ts";
import type { Strip } from "../../src/protocol/messages.ts";
import { linkProof } from "../../src/protocol/proof.ts";
import { FakeSocket } from "./helpers.ts";

const hello = {
  t: "hello", v: 1, id: "aabb", model: "m", fw: "f", w: 32, h: 32, round: false, mono: false,
  buttons: 2, paired: true, maxStrip: 8192, nonce: "0".repeat(32),
};
const token = "00112233445566778899aabbccddeeff";
const frame = (value: number) => new Uint8Array(32 * 32 * 2).fill(value);

let socket: FakeSocket;
let link: DeviceLink;
let reasons: string[];

beforeEach(() => {
  vi.useFakeTimers();
  socket = new FakeSocket();
  link = new DeviceLink(socket);
  reasons = [];
  link.onClose = (reason) => reasons.push(reason);
});
afterEach(() => {
  link.close();
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});

async function connect(extra: object = {}): Promise<void> {
  socket.receive({ ...hello, ...extra });
  const done = link.auth(token);
  await vi.advanceTimersByTimeAsync(0);
  answerAuth();
  await done;
}
function answerAuth(key = token): void {
  const { nonce } = socket.messages.at(-1) as unknown as { nonce: string };
  socket.receive({ t: "ready", proof: linkProof(key, "display", hello.nonce, nonce) });
}
const strips = () => socket.strips.map((b) => decodeStrip(b, hello, "rgb565") as Strip);
const lastSeq = () => strips().at(-1)!.seq;
const shown = () => socket.receive({ t: "shown", seq: lastSeq() });
const keepAlive = async (ms: number) => {
  for (let t = 0; t < ms; t += 1000) {
    await vi.advanceTimersByTimeAsync(1000);
    socket.receive({ t: "pong" });
  }
};

describe("session", () => {
  it("exposes hello and authenticates", async () => {
    await connect();
    await expect(link.waitHello()).resolves.toMatchObject({ id: "aabb" });
    expect(link.authenticated).toBe(true);
    const { nonce } = socket.messages[0] as unknown as { nonce: string };
    expect(socket.messages).toEqual([{ t: "auth", nonce, proof: linkProof(token, "app", hello.nonce, nonce) }]);
    expect(JSON.stringify(socket.messages)).not.toContain(token);
  });

  it("drops a display that does not know the token", async () => {
    socket.receive(hello);
    const refused = expect(link.auth(token)).rejects.toThrow("not the one you paired");
    await vi.advanceTimersByTimeAsync(0);
    answerAuth("f".repeat(32));
    await refused;
    expect(link.authenticated).toBe(false);
    expect(socket.closed).toBe(true);
  });

  it("closes on another protocol version", async () => {
    socket.receive({ ...hello, v: 2 });
    await expect(link.waitHello()).rejects.toThrow("version 2");
    expect(socket.closed).toBe(true);
    expect(link.hello).toBeNull();
  });

  it("closes when a row cannot fit in a strip", () => {
    socket.receive({ ...hello, w: 600, maxStrip: 1024 });
    expect(reasons).toHaveLength(1);
  });

  it("times out waiting for hello", async () => {
    const failed = expect(link.waitHello()).rejects.toThrow("in time");
    await vi.advanceTimersByTimeAsync(10_000);
    await failed;
  });

  it("rejects a refused token with its reason", async () => {
    socket.receive(hello);
    const done = link.auth("bad");
    socket.receive({ t: "denied", reason: "token" });
    await expect(done).rejects.toEqual(new DeniedError("token"));
  });

  it("pairs", async () => {
    const started = link.startPairing();
    socket.receive({ t: "pairing", expires: 60 });
    await expect(started).resolves.toBe(60);
    const wrong = link.submitCode("000000");
    socket.receive({ t: "denied", reason: "code" });
    await expect(wrong).rejects.toMatchObject({ reason: "code" });
    const right = link.submitCode("123456");
    socket.receive({ t: "paired", token });
    socket.receive({ t: "ready" });
    await expect(right).resolves.toBe(token);
    expect(link.authenticated).toBe(true);
  });

  it("keeps the token when the link drops before ready", async () => {
    const done = link.submitCode("123456");
    socket.receive({ t: "paired", token });
    socket.onClose("gone");
    await expect(done).resolves.toBe(token);
  });

  it("allows one request at a time and settles it on timeout", async () => {
    socket.receive(hello);
    const first = expect(link.auth(token)).rejects.toThrow("in time");
    await expect(link.startPairing()).rejects.toThrow("still waiting");
    await vi.advanceTimersByTimeAsync(10_000);
    await first;
  });

  it("settles everything when the socket closes", async () => {
    await connect();
    const sent = link.sendFrame(frame(1));
    const waiting = link.sendFrame(frame(2));
    const asked = expect(link.startPairing()).rejects.toThrow("gone");
    socket.onClose("gone");
    await asked;
    await expect(sent).resolves.toBe("failed");
    await expect(waiting).resolves.toBe("failed");
    await expect(link.sendFrame(frame(3))).resolves.toBe("failed");
    await expect(link.auth(token)).rejects.toThrow("closed");
    expect(reasons).toEqual(["gone"]);
  });

  it("pings, and drops a silent display after 25 s", async () => {
    await connect();
    await vi.advanceTimersByTimeAsync(24_999);
    expect(socket.messages.filter((m) => m.t === "ping")).toHaveLength(2);
    expect(link.closed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(link.closed).toBe(true);
    expect(socket.closed).toBe(true);
  });

  it("stays up while the display answers", async () => {
    await connect();
    await keepAlive(60_000);
    expect(link.closed).toBe(false);
  });

  it("closes when send throws", () => {
    socket.send = () => {
      throw new Error("dead");
    };
    link.identify();
    expect(reasons).toEqual(["send failed"]);
  });

  it("forwards buttons and status, ignores junk", async () => {
    const seen: unknown[] = [];
    link.onButton = (m) => seen.push(m.g);
    link.onStatus = (m) => seen.push(m.rssi);
    await connect();
    socket.onMessage("{nonsense");
    socket.receive({ t: "button", i: 0, g: "double" });
    socket.receive({ t: "status", battery: 50, charging: false, rssi: -40 });
    expect(seen).toEqual(["double", -40]);
  });

  it("sends the commands", async () => {
    await connect();
    link.setBrightness(9);
    link.identify();
    link.unpair();
    expect(socket.messages.slice(1)).toEqual([{ t: "brightness", value: 9 }, { t: "identify" }, { t: "unpair" }]);
  });
});

describe("frames", () => {
  it("refuses frames before authentication", async () => {
    socket.receive(hello);
    await expect(link.sendFrame(frame(1))).resolves.toBe("failed");
    expect(socket.strips).toHaveLength(0);
  });

  it("sends the whole frame first, then only changed rows", async () => {
    await connect();
    const first = link.sendFrame(frame(0));
    expect(strips()).toMatchObject([{ seq: 0, y: 0, rows: 32, last: true }]);
    shown();
    await expect(first).resolves.toBe("shown");
    const next = frame(0);
    next[64 * 3] = 1;
    const second = link.sendFrame(next);
    expect(strips().at(-1)).toMatchObject({ seq: 1, y: 3, rows: 1 });
    shown();
    await expect(second).resolves.toBe("shown");
    await expect(link.sendFrame(next)).resolves.toBe("unchanged");
  });

  it("accepts RGBA", async () => {
    await connect();
    void link.sendFrame(new Uint8ClampedArray(32 * 32 * 4).fill(255));
    expect(strips()[0]!.pixels).toEqual(frame(255));
    await expect(link.sendFrame(new Uint8Array(5))).rejects.toThrow(RangeError);
  });

  it("keeps one in flight and only the newest waiting", async () => {
    await connect();
    const a = link.sendFrame(frame(1));
    const b = link.sendFrame(frame(2));
    const c = link.sendFrame(frame(3));
    await expect(b).resolves.toBe("superseded");
    expect(strips()).toHaveLength(1);
    socket.receive({ t: "shown", seq: 999 });
    expect(strips()).toHaveLength(1);
    shown();
    await expect(a).resolves.toBe("shown");
    expect(strips().at(-1)!.pixels).toEqual(frame(3));
    shown();
    await expect(c).resolves.toBe("shown");
  });

  it("copies the caller's buffer", async () => {
    await connect();
    const buffer = frame(1);
    void link.sendFrame(buffer);
    shown();
    buffer.fill(2);
    void link.sendFrame(buffer);
    expect(strips()).toHaveLength(2);
  });

  it("closes when shown takes over 15 s", async () => {
    await connect();
    const sent = link.sendFrame(frame(1));
    await keepAlive(14_000);
    expect(link.closed).toBe(false);
    await keepAlive(1000).catch(() => {});
    await expect(sent).resolves.toBe("failed");
    expect(link.closed).toBe(true);
  });

  it.each([
    ["an error", () => socket.receive({ t: "error", msg: "strip: bad size" }), "failed"],
    ["identify", () => link.identify(), "shown"],
  ])("resends everything after %s", async (_name, disturb, result) => {
    await connect();
    const sent = link.sendFrame(frame(1));
    disturb();
    shown();
    await expect(sent).resolves.toBe(result);
    void link.sendFrame(frame(1));
    expect(strips().at(-1)).toMatchObject({ y: 0, rows: 32 });
  });

  it("wraps seq at 65536", async () => {
    await connect();
    for (let i = 0; i <= 65_536; i++) {
      void link.sendFrame(frame(i & 1));
      socket.receive({ t: "shown", seq: i & 0xffff });
      if (i === 65_535) expect(lastSeq()).toBe(65_535);
      if (i < 65_535) socket.sent.length = 0;
    }
    expect(lastSeq()).toBe(0);
  });
});
