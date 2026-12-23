// Orientation, scale and centring from source coordinates to output (metres, front +Z, up +Y).
import type { Vec3 } from "./components.ts";
import type { Axis } from "./config.ts";

const UNIT: Record<string, Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const vec = (a: Axis): Vec3 => UNIT[a[1]].map((v) => v * (a[0] === "-" ? -1 : 1)) as Vec3;
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export interface Transform { point(p: Vec3): Vec3 }

/** Rows of a proper rotation: output X = up x front, Y = up, Z = front. */
export function makeTransform(front: Axis, up: Axis, units: number, centre: Vec3): Transform {
  const f = vec(front), u = vec(up), r = cross(u, f);
  return {
    point: (p) => {
      const q: Vec3 = [(p[0] - centre[0]) * units, (p[1] - centre[1]) * units, (p[2] - centre[2]) * units];
      return [dot(r, q), dot(u, q), dot(f, q)];
    },
  };
}

export function applyToSoup(soup: Float32Array, t: Transform): Float32Array {
  const out = new Float32Array(soup.length);
  for (let i = 0; i < soup.length; i += 3) out.set(t.point([soup[i], soup[i + 1], soup[i + 2]]), i);
  return out;
}

/** cos and sin of an angle in degrees, exact for multiples of 90. */
function trig(deg: number): [number, number] {
  const d = ((deg % 360) + 360) % 360;
  if (d % 90 === 0) return [[1, 0, -1, 0][d / 90], [0, 1, 0, -1][d / 90]];
  const r = (deg * Math.PI) / 180;
  return [Math.cos(r), Math.sin(r)];
}

/** Place a source file: rotate about its origin (X, then Y, then Z, in degrees), then add offset. */
export function placeSoup(soup: Float32Array, rotate: Vec3, offset: Vec3): Float32Array {
  if (rotate.every((d) => d === 0) && offset.every((d) => d === 0)) return soup;
  const [[cx, sx], [cy, sy], [cz, sz]] = rotate.map(trig);
  const out = new Float32Array(soup.length);
  for (let i = 0; i < soup.length; i += 3) {
    let [x, y, z] = [soup[i], soup[i + 1], soup[i + 2]];
    [y, z] = [y * cx - z * sx, y * sx + z * cx];
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    [x, y] = [x * cz - y * sz, x * sz + y * cz];
    out[i] = x + offset[0]; out[i + 1] = y + offset[1]; out[i + 2] = z + offset[2];
  }
  return out;
}
