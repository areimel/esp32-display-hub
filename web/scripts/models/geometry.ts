// Geometry helpers: creased normals for a triangle soup, and the generated flat discs and rects.
import { BufferAttribute, BufferGeometry } from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

export interface MeshData {
  positions: Float32Array<ArrayBuffer>;
  normals: Float32Array<ArrayBuffer>;
  uvs?: Float32Array<ArrayBuffer>;
}

/** Smooth normals except across edges sharper than creaseDeg. Flat faces stay flat. */
export function creasedMesh(soup: Float32Array, creaseDeg: number): MeshData {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(soup, 3));
  const c = toCreasedNormals(g, (creaseDeg * Math.PI) / 180);
  return { positions: new Float32Array(c.getAttribute("position").array), normals: new Float32Array(c.getAttribute("normal").array) };
}

export interface FlatMesh extends MeshData {
  indices: Uint16Array<ArrayBuffer>;
}

/** A convex outline (counter-clockwise points relative to its centre) as an indexed triangle
 * fan in the XY plane at height z. A front shape faces +Z; a back shape faces -Z (winding and
 * normals flipped). With uv, the w x h bounding rectangle maps to the unit square as seen from
 * the side it faces (u left to right, v bottom to top). */
function flatShape(cx: number, cy: number, z: number, outline: [number, number][], w: number, h: number, facing: "front" | "back", uv: boolean): FlatMesh {
  const sign = facing === "front" ? 1 : -1;
  const n = outline.length;
  const positions = [cx, cy, z];
  const uvs = [0.5, 0.5];
  for (const [dx, dy] of outline) {
    positions.push(cx + dx, cy + dy, z);
    uvs.push(0.5 + (sign * dx) / w, 0.5 + dy / h);
  }
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const [b, c] = [1 + i, 1 + ((i + 1) % n)];
    indices.push(0, sign > 0 ? b : c, sign > 0 ? c : b);
  }
  const normals = new Float32Array((n + 1) * 3);
  for (let i = 0; i <= n; i++) normals[i * 3 + 2] = sign;
  return {
    positions: new Float32Array(positions), normals, indices: new Uint16Array(indices),
    ...(uv ? { uvs: new Float32Array(uvs) } : {}),
  };
}

/** Flat disc: a circle of `segments` points, its bounding square mapped to the unit square. */
export function disc(cx: number, cy: number, z: number, radius: number, segments: number, facing: "front" | "back", uv: boolean): FlatMesh {
  const outline = Array.from({ length: segments }, (_, i): [number, number] => {
    const a = (i / segments) * Math.PI * 2;
    return [Math.cos(a) * radius, Math.sin(a) * radius];
  });
  return flatShape(cx, cy, z, outline, radius * 2, radius * 2, facing, uv);
}

/** Flat rectangle, width along X and height along Y, with optional rounded corners
 * (`segments` arc steps per corner). Its bounding rectangle maps to the unit square. */
export function rect(cx: number, cy: number, z: number, width: number, height: number, radius: number, segments: number, facing: "front" | "back", uv: boolean): FlatMesh {
  const hw = width / 2, hh = height / 2;
  const outline: [number, number][] = [];
  // Corners counter-clockwise from top-right; each is an arc from angle a0 to a0 + 90 degrees.
  const corners: [number, number, number][] = [[hw, hh, 0], [-hw, hh, 90], [-hw, -hh, 180], [hw, -hh, 270]];
  for (const [x, y, a0] of corners) {
    const steps = radius > 0 ? segments : 0;
    for (let i = 0; i <= steps; i++) {
      const a = ((a0 + (steps ? (i / steps) * 90 : 45)) * Math.PI) / 180;
      outline.push(radius > 0
        ? [x - Math.sign(x) * radius + Math.cos(a) * radius, y - Math.sign(y) * radius + Math.sin(a) * radius]
        : [x, y]);
    }
  }
  return flatShape(cx, cy, z, outline, width, height, facing, uv);
}
