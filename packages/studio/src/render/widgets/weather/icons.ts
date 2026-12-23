import type { WeatherIcon } from "@display-hub/core";
import type { Painter } from "../../painter.ts";

/** An icon's frame: centre and side length; offsets below are shares of the side. */
interface Frame { p: Painter; x: number; y: number; s: number }

const at = (f: Frame, dx: number, dy: number): [number, number] => [f.x + dx * f.s, f.y + dy * f.s];
const stroke = (f: Frame, from: [number, number], to: [number, number], width: number, color: string) =>
  f.p.line(...at(f, ...from), ...at(f, ...to), Math.max(1.5, width * f.s), color);

function sun(f: Frame, dx: number, dy: number, r: number): void {
  const color = f.p.palette.accent;
  f.p.circle(...at(f, dx, dy), r * f.s, { fill: color });
  for (let i = 0; i < 8; i++) {
    const [c, s] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
    stroke(f, [dx + c * r * 1.4, dy + s * r * 1.4], [dx + c * r * 1.85, dy + s * r * 1.85], r * 0.27, color);
  }
}

function moon(f: Frame, dx: number, dy: number, r: number): void {
  const { ctx, palette } = f.p;
  const [x, y] = at(f, dx, dy);
  const R = r * f.s;
  // A crescent is the disc minus a bite from the upper right, traced as two arcs.
  const [bx, by, br] = [0.52 * R, -0.36 * R, 0.82 * R];
  const d = Math.hypot(bx, by);
  const towards = Math.atan2(by, bx);
  const outer = Math.acos((R * R + d * d - br * br) / (2 * R * d));
  const inner = Math.acos((br * br + d * d - R * R) / (2 * br * d));
  ctx.beginPath();
  ctx.arc(x, y, R, towards + outer, towards - outer + Math.PI * 2);
  ctx.arc(x + bx, y + by, br, towards + Math.PI + inner, towards + Math.PI - inner, true);
  ctx.fillStyle = palette.accent;
  ctx.fill();
}

/** A cloud of width `w`, with a background halo so it reads against whatever is behind it. */
function cloud(f: Frame, dx: number, dy: number, w: number, color: string): void {
  const { ctx, palette } = f.p;
  const [x, y] = at(f, dx, dy);
  const u = w * f.s;
  const puff = (cx: number, cy: number, r: number) => {
    ctx.moveTo(x + (cx + r) * u, y + cy * u);
    ctx.arc(x + cx * u, y + cy * u, r * u, 0, Math.PI * 2);
  };
  ctx.beginPath();
  puff(-0.25, 0.07, 0.19);
  puff(-0.02, -0.07, 0.27);
  puff(0.25, 0.08, 0.18);
  ctx.rect(x - 0.25 * u, y + 0.05 * u, 0.5 * u, 0.21 * u);
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = Math.max(3, f.s * 0.07);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
}

function drops(f: Frame, xs: number[], length: number): void {
  for (const x of xs) stroke(f, [x + length * 0.2, 0.24], [x - length * 0.2, 0.24 + length], 0.065, f.p.palette.accent);
}

function flake(f: Frame, dx: number, dy: number): void {
  const r = 0.085;
  for (let i = 0; i < 3; i++) {
    const [c, s] = [Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r];
    stroke(f, [dx - c, dy - s], [dx + c, dy + s], 0.032, f.p.palette.ink);
  }
}

function bolt(f: Frame): void {
  const { ctx, palette } = f.p;
  ctx.beginPath();
  for (const [x, y] of [[0.04, 0.05], [-0.14, 0.28], [-0.02, 0.28], [-0.08, 0.48], [0.16, 0.2], [0.03, 0.2], [0.12, 0.05]] as const) ctx.lineTo(...at(f, x, y));
  ctx.closePath();
  ctx.strokeStyle = palette.bg;
  ctx.lineWidth = Math.max(2, f.s * 0.05);
  ctx.stroke();
  ctx.fillStyle = palette.accent;
  ctx.fill();
}

/** Draw a weather icon centred on (cx, cy) inside a square of side `size`. */
export function weatherIcon(p: Painter, icon: WeatherIcon, cx: number, cy: number, size: number, isDay = true): void {
  const f: Frame = { p, x: cx, y: cy, s: size };
  const { ink, dim } = p.palette;
  const sky = isDay ? sun : moon;
  const low = (w = 0.86) => cloud(f, 0, -0.1, w, ink);
  switch (icon) {
    case "clear":
      return sky(f, 0, 0, isDay ? 0.25 : 0.36);
    case "partly":
      sky(f, -0.14, -0.15, isDay ? 0.18 : 0.26);
      return cloud(f, 0.06, 0.12, 0.84, ink);
    case "cloudy":
      cloud(f, 0.14, -0.14, 0.68, p.mono ? ink : dim);
      return cloud(f, -0.07, 0.1, 0.85, ink);
    case "fog":
      cloud(f, 0, -0.18, 0.76, ink);
      for (const [y, x0, x1] of [[0.15, -0.38, 0.3], [0.29, -0.28, 0.4], [0.43, -0.36, 0.22]] as const) stroke(f, [x0, y], [x1, y], 0.065, dim);
      return;
    case "drizzle":
      low();
      return drops(f, [-0.22, 0, 0.22], 0.08);
    case "rain":
      low();
      return drops(f, [-0.24, -0.02, 0.2], 0.22);
    case "showers":
      sky(f, -0.2, -0.24, isDay ? 0.14 : 0.2);
      cloud(f, 0.05, -0.04, 0.8, ink);
      return drops(f, [-0.18, 0.04, 0.26], 0.18);
    case "snow":
      low();
      flake(f, -0.24, 0.29);
      flake(f, 0.02, 0.39);
      return flake(f, 0.27, 0.29);
    case "thunder":
      low();
      return bolt(f);
    default: {
      const style = { size: Math.round(size * 0.9), weight: 700 as const, color: dim, align: "center" as const };
      return p.text("?", cx, cy - p.capHeight(style.size) / 2, style);
    }
  }
}
