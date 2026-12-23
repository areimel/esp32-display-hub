import { decodePixels, decodeStrip, formatFor, rowBytes, type Panel, type Strip } from "@display-hub/core";

/** The panel's memory, kept in wire format so strips are copied in untouched. */
export class FrameBuffer {
  private readonly bytes: Uint8Array;
  private readonly row: number;
  private readonly written: Uint8Array;

  constructor(private readonly panel: Panel) {
    this.row = rowBytes(panel.w, formatFor(panel));
    this.bytes = new Uint8Array(this.row * panel.h);
    this.written = new Uint8Array(panel.h);
  }

  write(message: Uint8Array): Strip | { error: string } {
    const strip = decodeStrip(message, this.panel, formatFor(this.panel));
    if ("error" in strip) return strip;
    this.bytes.set(strip.pixels, strip.y * this.row);
    this.written.fill(1, strip.y, strip.y + strip.rows);
    return strip;
  }

  /** Starts a new coverage check; the picture itself stays. */
  forgetWritten(): void {
    this.written.fill(0);
  }

  get missingRows(): number {
    return this.written.reduce((missing, row) => missing + (row ? 0 : 1), 0);
  }

  rgba(): Uint8ClampedArray {
    return decodePixels(this.bytes, this.panel);
  }
}
