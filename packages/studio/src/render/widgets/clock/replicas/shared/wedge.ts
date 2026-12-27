import type { Painter } from "../../../../painter.ts";
import { polar, type Dial } from "../../dial.ts";

/** A straight piece along `turn`, from radius `from` to `to`, `w0` wide at the start and `w1` at the end. */
export function wedge(p: Painter, d: Dial, turn: number, from: number, to: number, w0: number, w1: number, color: string): void {
  const side = (at: number, half: number): [number, number] => {
    const [x, y] = polar(d, turn, at);
    return [x + Math.cos(turn * Math.PI * 2) * half, y + Math.sin(turn * Math.PI * 2) * half];
  };
  p.polygon([side(from, -w0 / 2), side(from, w0 / 2), side(to, w1 / 2), side(to, -w1 / 2)], color);
}
