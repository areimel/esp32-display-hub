import { vi } from "vitest";
import type { Device, Library, Playlist } from "../../src/model/library.ts";
import type { SavedWidget } from "../../src/model/widget.ts";
import type { FoundService, Platform, RenderJob, Socket } from "../../src/ports.ts";
import { parseAppMessage } from "../../src/protocol/codec.ts";
import type { DeviceMessage } from "../../src/protocol/messages.ts";
import { linkProof } from "../../src/protocol/proof.ts";
import { Hub } from "../../src/engine/hub.ts";

export const TOKEN = "0123456789abcdef0123456789abcdef";
export const CODE = "123456";
const NONCE = "0".repeat(32);

export const widget = (id: string, name = `Widget ${id}`): SavedWidget =>
  ({ id, name, widget: { type: "text", text: id, align: "center" } });

export const playlist = (id: string, widgets: string[], seconds = 10): Playlist => ({
  id, name: `List ${id}`,
  pages: widgets.map((widgetId) => ({ id: `${id}-${widgetId}`, layout: "full", seconds, cells: [{ widgetId, theme: "dark" }] })),
});

export const device = (id: string, patch: Partial<Device> = {}): Device => ({
  id, name: id, model: "fake", host: `${id}.local`, port: 7780,
  panel: { w: 32, h: 32, round: false, mono: false }, brightness: 100, show: { kind: "playlist", id: "p1" }, ...patch,
});

export const library = (devices: Device[] = []): Library => ({
  version: 2,
  widgets: [widget("a"), widget("b"), widget("c")],
  playlists: [playlist("p1", ["a", "b"]), playlist("p2", ["c", "a"])],
  devices,
  settings: { location: null, units: "metric", hour24: true, timeZone: null },
});

/** What a job draws in its first cell: a text widget's text, or the type of any other. */
const drawn = ({ scene }: RenderJob): string => {
  const first = scene.cells[0]?.widget;
  return first?.type === "text" ? first.text : (first?.type ?? "");
};

/** A display at `host`, speaking the protocol. */
export class FakeDisplay {
  host: string;
  token: string | null = TOKEN;
  buttons = 2;
  mono = false;
  battery: number | null = null;
  down = false;
  frames = 0;
  brightness: number[] = [];
  identified = 0;
  unpaired = 0;
  connections = 0;
  private wrong = 0;
  private live: Socket[] = [];

  constructor(readonly id: string) {
    this.host = `${id}.local`;
  }

  open(): Socket {
    this.connections++;
    let authed = false;
    let closed = false;
    const reply = (msg: DeviceMessage) => queueMicrotask(() => !closed && socket.onMessage(JSON.stringify(msg)));
    const socket: Socket = {
      onMessage: () => {},
      onClose: () => {},
      close: () => {
        closed = true;
        this.live = this.live.filter((s) => s !== socket);
      },
      send: (data) => {
        if (closed) return;
        if (typeof data !== "string") {
          const view = new DataView(data.buffer);
          if (view.getUint8(1) & 1) {
            this.frames++;
            reply({ t: "shown", seq: view.getUint16(2, true) });
          }
          return;
        }
        const msg = parseAppMessage(data)!;
        if (msg.t === "auth") {
          const proof = (who: "app" | "display") => linkProof(this.token ?? "", who, NONCE, msg.nonce);
          authed = this.token !== null && msg.proof === proof("app");
          reply(authed ? { t: "ready", proof: proof("display") } : { t: "denied", reason: "token" });
          if (authed && this.battery !== null) reply({ t: "status", battery: this.battery, charging: false, rssi: -50 });
        } else if (msg.t === "pair") {
          this.wrong = 0;
          reply(this.token ? { t: "denied", reason: "paired" } : { t: "pairing", expires: 60 });
        } else if (msg.t === "code") {
          if (this.wrong >= 3) reply({ t: "denied", reason: "expired" });
          else if (msg.code !== CODE) {
            this.wrong++;
            reply({ t: "denied", reason: "code" });
          } else {
            this.token = TOKEN;
            authed = true;
            reply({ t: "paired", token: TOKEN });
            reply({ t: "ready" });
          }
        } else if (msg.t === "ping") reply({ t: "pong" });
        else if (authed && msg.t === "brightness") this.brightness.push(msg.value);
        else if (authed && msg.t === "identify") this.identified++;
        else if (authed && msg.t === "unpair") {
          this.unpaired++;
          this.token = null;
        }
      },
    };
    this.live.push(socket);
    setTimeout(() => reply({
      t: "hello", v: 1, id: this.id, model: "fake", fw: "1", w: 32, h: 32, round: false, mono: this.mono,
      buttons: this.buttons, paired: this.token !== null, maxStrip: 4096, nonce: NONCE,
    }), 1);
    return socket;
  }

  press(i: number, g: "single" | "double"): void {
    for (const socket of this.live) socket.onMessage(JSON.stringify({ t: "button", i, g }));
  }

  drop(): void {
    const sockets = this.live;
    this.live = [];
    for (const socket of sockets) socket.onClose("gone");
  }
}

export class FakePlatform implements Platform {
  displays: FakeDisplay[] = [];
  stored: unknown = null;
  saves: Library[] = [];
  tokens: Record<string, string> = {};
  logs: string[] = [];
  rendered: RenderJob[] = [];
  renderFails = false;
  private announceTo: (services: FoundService[]) => void = () => {};

  add(id: string): FakeDisplay {
    const display = new FakeDisplay(id);
    this.displays.push(display);
    this.tokens[id] = TOKEN;
    return display;
  }

  /** Pictures rendered, oldest first. */
  get shown(): string[] {
    return this.rendered.map(drawn);
  }

  announce(displays: FakeDisplay[]): void {
    this.announceTo(displays.map((d) => ({ id: d.id, host: d.host, port: 7780 })));
  }

  loadLibrary = async () => this.stored;
  saveLibrary = async (value: Library) => void this.saves.push(value);
  loadTokens = async () => ({ ...this.tokens });
  saveTokens = async (value: Record<string, string>) => void (this.tokens = value);
  connect = async (host: string) => {
    const display = this.displays.find((d) => d.host === host && !d.down);
    if (!display) throw new Error("unreachable");
    return display.open();
  };
  discover = (onChange: (services: FoundService[]) => void) => {
    this.announceTo = onChange;
    return () => void (this.announceTo = () => {});
  };
  fetchText = async (): Promise<string> => {
    throw new Error("offline");
  };
  render = async (job: RenderJob) => {
    if (this.renderFails) throw new Error("boom");
    this.rendered.push(job);
    const shade = (drawn(job).charCodeAt(0) * 40) % 256;
    return new Uint8ClampedArray(job.panel.w * job.panel.h * 4).fill(shade);
  };
  now = () => Date.now();
  log = (message: string) => void this.logs.push(message);
}

export const wait = (ms = 500) => vi.advanceTimersByTimeAsync(ms);

export async function startHub(platform: FakePlatform, defaults: Library = library()): Promise<Hub> {
  const hub = new Hub(platform, { defaults });
  await hub.start();
  await wait();
  return hub;
}
