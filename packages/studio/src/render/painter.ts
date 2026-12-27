import type { ThemeId } from "@display-hub/core";
import type { Box } from "./types.ts";

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Align = "left" | "center" | "right";
export interface Palette { bg: string; ink: string; dim: string; line: string; accent: string; alert: string }

// The desk clock's palette (firmware/lib/display/src/Theme.h), and a light companion.
export const palettes: Record<ThemeId, Palette> = {
  dark: { bg: "#141310", ink: "#efebe0", dim: "#a39e90", line: "#39372f", accent: "#ff5b1a", alert: "#e02018" },
  light: { bg: "#f6f3ea", ink: "#1b1a16", dim: "#6d685b", line: "#cfcabb", accent: "#d9430a", alert: "#c01810" },
};
// E-ink has two colours: no greys, so nothing depends on dithering thin strokes.
export const monoPalettes: Record<ThemeId, Palette> = {
  dark: { bg: "#000", ink: "#fff", dim: "#fff", line: "#fff", accent: "#fff", alert: "#fff" },
  light: { bg: "#fff", ink: "#000", dim: "#000", line: "#000", accent: "#000", alert: "#000" },
};

export const DISPLAY_FONT = "Barlow Condensed"; // numerals and headings
export const TEXT_FONT = "Barlow";
export interface TextStyle { size: number; weight?: 400 | 500 | 600 | 700; font?: typeof DISPLAY_FONT | typeof TEXT_FONT; color?: string; align?: Align }

/** Text and shape helpers shared by every widget. `y` for text is the top of its capital letters. */
export class Painter {
  constructor(readonly ctx: Ctx, readonly palette: Palette, readonly mono: boolean) {}

  private setFont(s: TextStyle): void {
    // Thin strokes break up when a frame is reduced to one bit, so mono panels never go under semibold.
    const weight = this.mono ? Math.max(600, s.weight ?? 500) : (s.weight ?? 500);
    this.ctx.font = `${weight} ${s.size}px "${s.font ?? DISPLAY_FONT}", sans-serif`;
  }
  /** Cap height of the bundled fonts, as a share of the font size. */
  capHeight(size: number): number { return size * 0.7; }

  measure(text: string, style: TextStyle): number {
    this.setFont(style);
    return this.ctx.measureText(text).width;
  }
  /** Largest whole size whose text fits both limits (never under 8). */
  fit(text: string, maxW: number, maxCapH: number, style: Omit<TextStyle, "size"> = {}): number {
    let size = Math.floor(maxCapH / 0.7);
    const width = this.measure(text, { ...style, size: 100 }) / 100;
    if (width > 0) size = Math.min(size, Math.floor(maxW / width));
    return Math.max(8, size);
  }
  text(text: string, x: number, y: number, style: TextStyle): void {
    this.setFont(style);
    this.ctx.fillStyle = style.color ?? this.palette.ink;
    this.ctx.textAlign = style.align ?? "left";
    this.ctx.textBaseline = "alphabetic";
    this.ctx.fillText(text, Math.round(x), Math.round(y + this.capHeight(style.size)));
  }
  /** One line, cut with an ellipsis when it is wider than `maxW`. */
  ellipsize(text: string, maxW: number, style: TextStyle): string {
    return this.wrap(text.replace(/\s+/g, " "), maxW, 1, style)[0] ?? "";
  }
  /** Word-wrap to `maxLines`, ending with an ellipsis when text is cut. Keeps explicit newlines. */
  wrap(text: string, maxW: number, maxLines: number, style: TextStyle): string[] {
    const fits = (s: string) => this.measure(s, style) <= maxW;
    const cut = (s: string) => {
      let t = s;
      while (t && !fits(`${t}…`)) t = t.slice(0, -1);
      return `${t.trimEnd()}…`;
    };
    const lines: string[] = [];
    for (const paragraph of text.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (fits(next)) line = next;
        else { if (line) lines.push(line); line = fits(word) ? word : cut(word); }
      }
      lines.push(line);
    }
    if (lines.length <= maxLines) return lines;
    const kept = lines.slice(0, Math.max(1, maxLines));
    kept[kept.length - 1] = cut(kept[kept.length - 1] ?? "");
    return kept;
  }

  rect(b: Box, color = this.palette.line): void { this.ctx.fillStyle = color; this.ctx.fillRect(b.x, b.y, b.w, b.h); }
  line(x0: number, y0: number, x1: number, y1: number, width = 1, color = this.palette.line): void {
    this.ctx.strokeStyle = color; this.ctx.lineWidth = width; this.ctx.lineCap = "round";
    this.ctx.beginPath(); this.ctx.moveTo(x0, y0); this.ctx.lineTo(x1, y1); this.ctx.stroke();
  }
  /** A closed shape through `points`, filled unless `outline` gives a stroke width. */
  polygon(points: readonly (readonly [number, number])[], color: string, outline?: number): void {
    this.ctx.beginPath();
    for (const [x, y] of points) this.ctx.lineTo(x, y);
    this.ctx.closePath();
    if (outline === undefined) { this.ctx.fillStyle = color; this.ctx.fill(); return; }
    this.ctx.strokeStyle = color; this.ctx.lineWidth = outline; this.ctx.stroke();
  }
  circle(cx: number, cy: number, r: number, style: { fill?: string; stroke?: string; width?: number }): void {
    this.ctx.beginPath(); this.ctx.arc(cx, cy, Math.max(0, r), 0, Math.PI * 2);
    if (style.fill) { this.ctx.fillStyle = style.fill; this.ctx.fill(); }
    if (style.stroke) { this.ctx.strokeStyle = style.stroke; this.ctx.lineWidth = style.width ?? 1; this.ctx.stroke(); }
  }
}

export const inset = (b: Box, by: number): Box => ({ x: b.x + by, y: b.y + by, w: b.w - by * 2, h: b.h - by * 2 });
/** Outer margin for a widget, from the smaller side of its box. */
export const padFor = (b: Box): number => Math.max(4, Math.round(Math.min(b.w, b.h) * 0.06));
