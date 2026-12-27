import type { DeviceStatus } from "../api.ts";
import type { WidgetData } from "../data/types.ts";
import type { Device, Library } from "../model/library.ts";
import { redrawMs } from "../model/screen.ts";
import type { FoundService, Platform } from "../ports.ts";
import { DeniedError, type ButtonMessage, type DeviceLink, type DeviceStatusMessage } from "../protocol/link.ts";
import type { DeviceHello } from "../protocol/messages.ts";
import { frameInputs, sameInputs } from "./frameInputs.ts";
import { Painter, type Job } from "./painter.ts";
import { advance, endsAt, step, sync, type PlayerState } from "./player.ts";
import { openLink } from "./util.ts";

const RETRY_MIN_MS = 2_000;
const RETRY_MAX_MS = 30_000;
const IDENTIFY_MS = 3_000;
const REJECTED = "The display no longer accepts this app. Pair it again.";

/** What a runner needs from the hub. */
export interface RunnerHost {
  platform: Platform;
  library(): Library;
  data(): WidgetData;
  token(id: string): string | undefined;
  found(id: string): FoundService | undefined;
  /** The display answered; its address or panel may differ from what is saved. */
  seen(id: string, at: { host: string; port: number }, hello: DeviceHello): void;
  changed(): void;
}

/** Keeps one paired display connected and playing its playlist. */
export class DeviceRunner {
  status: DeviceStatus = {
    link: "offline", screenId: null, itemIndex: 0, battery: null, charging: false, rssi: null, error: null,
  };
  private link: DeviceLink | null = null;
  private painter: Painter | null = null;
  private player: PlayerState | null = null;
  private inputs: unknown[] = [];
  private brightness = 0;
  private retryMs = RETRY_MIN_MS;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private tick: ReturnType<typeof setTimeout> | undefined;
  private attempt = 0; // a newer attempt, or stop, abandons older ones

  constructor(private readonly id: string, private readonly host: RunnerHost) {}

  start(): void {
    void this.connect();
  }

  stop(): void {
    this.attempt++;
    clearTimeout(this.retry);
    this.drop()?.close();
  }

  /** Tells the display to forget us, when it can hear it. */
  unpair(): void {
    if (this.painter) this.link?.unpair();
    this.stop();
  }

  /** Something changed that may let a failed connection work: try again now. */
  poke(): void {
    if (this.status.link === "online" || this.status.link === "connecting") return;
    this.retryMs = RETRY_MIN_MS;
    void this.connect();
  }

  identify(): void {
    const { link, painter } = this.online();
    link.identify();
    painter.hold(IDENTIFY_MS);
  }

  step(by: 1 | -1): void {
    this.online();
    this.player = step(this.player, ...this.playlist(), by, this.host.platform.now());
    this.follow(0);
  }

  /** Call after any change to the library or the data. */
  sync(): void {
    const device = this.device();
    if (!device || !this.painter || !this.link) return;
    if (device.brightness !== this.brightness) {
      this.brightness = device.brightness;
      this.link.setBrightness(device.brightness);
    }
    this.player = sync(this.player, ...this.playlist(), this.host.platform.now());
    this.follow();
  }

  private online(): { link: DeviceLink; painter: Painter } {
    if (!this.link || !this.painter) throw new Error("That display is not connected");
    return { link: this.link, painter: this.painter };
  }

  private device(): Device | undefined {
    return this.host.library().devices.find((d) => d.id === this.id);
  }

  private playlist() {
    const library = this.host.library();
    const playlistId = this.device()?.playlistId;
    return [library.playlists.find((p) => p.id === playlistId), new Set(library.screens.map((s) => s.id))] as const;
  }

  private job(): Job | null {
    const { screens, settings } = this.host.library();
    const screen = screens.find((s) => s.id === this.player?.screenId);
    return screen ? { screen, settings, data: this.host.data() } : null;
  }

  private set(patch: Partial<DeviceStatus>): void {
    const keys = Object.keys(patch) as (keyof DeviceStatus)[];
    if (keys.every((key) => this.status[key] === patch[key])) return;
    this.status = { ...this.status, ...patch };
    this.host.changed();
  }

  /** Publishes where the player is, redraws if the picture changed, and sets the next wake-up. */
  private follow(delay?: number): void {
    this.set({ screenId: this.player?.screenId ?? null, itemIndex: this.player?.index ?? 0 });
    const job = this.job();
    const inputs = job ? frameInputs(job.screen, job.settings, job.data) : [];
    if (!sameInputs(inputs, this.inputs)) {
      this.inputs = inputs;
      this.painter?.request(delay);
    }
    this.schedule();
  }

  /**
   * Wakes when the shown screen's clock next changes it (`redrawMs`: a second or a minute) or when
   * the current item ends, whichever is first. Every `follow` calls this, so it tracks the screen.
   */
  private schedule(): void {
    clearTimeout(this.tick);
    const now = this.host.platform.now();
    const every = redrawMs(this.job()?.screen, this.link?.hello?.mono ?? true);
    const boundary = (Math.floor(now / every) + 1) * every;
    const next = Math.min(boundary, endsAt(this.player, ...this.playlist()) ?? boundary);
    this.tick = setTimeout(() => {
      const time = this.host.platform.now();
      this.player = advance(this.player, ...this.playlist(), time);
      if (time >= boundary) this.painter?.request(0);
      this.follow(0);
    }, Math.max(0, next - now));
  }

  private press({ i, g }: ButtonMessage): void {
    const two = (this.link?.hello?.buttons ?? 0) >= 2;
    const by = g === "single" && (!two || i === 0) ? 1 : (two ? i === 1 && g === "single" : g === "double") ? -1 : null;
    if (by !== null) this.step(by);
  }

  private health({ battery, charging, rssi }: DeviceStatusMessage): void {
    this.set({ battery: battery < 0 ? null : battery, charging, rssi });
  }

  /** Lets go of the current link, if any, and returns it. */
  private drop(): DeviceLink | null {
    const link = this.link;
    clearTimeout(this.tick);
    this.painter?.stop();
    this.painter = null;
    this.link = null;
    if (link) link.onClose = link.onButton = link.onStatus = () => {};
    return link;
  }

  private async connect(): Promise<void> {
    clearTimeout(this.retry);
    const device = this.device();
    if (!device) return;
    const attempt = ++this.attempt;
    const token = this.host.token(this.id);
    if (!token) return this.set({ link: "rejected", error: REJECTED });
    const { host, port } = this.host.found(this.id) ?? device;
    this.set({ link: "connecting" });
    let link: DeviceLink | null = null;
    try {
      link = await openLink(this.host.platform, host, port);
      const hello = await link.waitHello();
      // The first status comes right behind the answer to auth, before we get to run again.
      link.onStatus = (msg) => this.health(msg);
      if (hello.id !== this.id) throw new Error("A different display answered at that address");
      if (attempt !== this.attempt) return link.close();
      await link.auth(token);
      if (attempt !== this.attempt) return link.close();
      this.attach(link, hello, { host, port });
    } catch (error) {
      link?.close();
      if (attempt !== this.attempt) return;
      if (error instanceof DeniedError && error.reason === "token") return this.set({ link: "rejected", error: REJECTED });
      this.lost(error instanceof Error ? error.message : "Could not reach the display");
    }
  }

  private attach(link: DeviceLink, hello: DeviceHello, at: { host: string; port: number }): void {
    if (link.closed) return this.lost("The display closed the connection");
    this.link = link;
    this.retryMs = RETRY_MIN_MS;
    link.onClose = () => {
      this.drop();
      this.lost("The connection to the display was lost");
    };
    link.onButton = (msg) => this.press(msg);
    this.host.seen(this.id, at, hello);
    const { w, h, round, mono } = hello;
    this.painter = new Painter(this.host.platform, link, { w, h, round, mono }, () => this.job(), (error) => this.set({ error }));
    this.brightness = 0;
    this.inputs = [];
    this.set({ link: "online", error: null });
    this.player = advance(this.player, ...this.playlist(), this.host.platform.now());
    this.sync();
  }

  private lost(error: string): void {
    this.set({ link: "offline", error });
    clearTimeout(this.retry);
    this.retry = setTimeout(() => void this.connect(), this.retryMs);
    this.retryMs = Math.min(this.retryMs * 2, RETRY_MAX_MS);
  }
}
