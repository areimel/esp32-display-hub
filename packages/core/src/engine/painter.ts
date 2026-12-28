import type { Panel } from "../model/library.ts";
import type { Platform, RenderJob } from "../ports.ts";
import type { DeviceLink } from "../protocol/link.ts";
import { withTimeout } from "./util.ts";

const RENDER_MS = 30_000;
const DEBOUNCE_MS = 150;
const RESEND_MS = 5_000;
const MAX_RESENDS = 3; // after that the next minute tries again

export type Job = Omit<RenderJob, "panel" | "now">;

/**
 * Draws and sends the pictures for one connection: one render at a time, the newest request
 * wins, and a frame that did not arrive is sent again.
 */
export class Painter {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private rendering = false;
  private again = false;
  private heldUntil = 0;
  private resends = 0;

  constructor(
    private readonly platform: Pick<Platform, "render" | "now" | "log">,
    private readonly link: DeviceLink,
    private readonly panel: Panel,
    /** What should be on the display now; null when nothing should. */
    private readonly job: () => Job | null,
    private readonly failed: (message: string | null) => void,
  ) {}

  /** Draws after `delay`; requests made meanwhile are merged. */
  request(delay = DEBOUNCE_MS): void {
    clearTimeout(this.timer);
    const wait = Math.max(delay, this.heldUntil - this.platform.now());
    this.timer = setTimeout(() => void this.paint(), wait);
  }

  /** Leaves the display alone for a while, then draws again. */
  hold(ms: number): void {
    this.heldUntil = this.platform.now() + ms;
    this.request(ms);
  }

  stop(): void {
    clearTimeout(this.timer);
  }

  private async paint(): Promise<void> {
    if (this.rendering) {
      this.again = true;
      return;
    }
    const job = this.job();
    if (!job || this.link.closed) return;
    this.rendering = true;
    try {
      const rgba = await withTimeout(
        this.platform.render({ ...job, panel: this.panel, now: this.platform.now() }),
        RENDER_MS,
        "render timed out",
      );
      // Identify may have started while we were drawing.
      if (this.platform.now() >= this.heldUntil) this.send(rgba);
      this.failed(null);
    } catch {
      this.platform.log("A picture could not be drawn");
      this.failed("Could not draw the picture");
      this.retry();
    } finally {
      this.rendering = false;
      if (this.again) {
        this.again = false;
        this.request(0);
      }
    }
  }

  private retry(): void {
    if (!this.link.closed && this.resends++ < MAX_RESENDS) this.request(RESEND_MS);
  }

  /** Not awaited: the link keeps only the newest frame waiting behind the one in flight. */
  private send(rgba: Uint8ClampedArray): void {
    this.link.sendFrame(rgba).then(
      (result) => {
        if (result === "shown" || result === "unchanged") this.resends = 0;
        else if (result === "failed") this.retry();
      },
      () => this.failed("The picture does not fit the display"),
    );
  }
}
