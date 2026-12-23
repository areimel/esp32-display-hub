// Reduce the triangles of a part before its normals are computed.
import { Document } from "@gltf-transform/core";
import { simplify, weld } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";

/** Weld a triangle soup on position alone, simplify it with meshoptimizer, and return a soup again.
 * Normals are not involved: the caller computes creased normals from the simplified result, so
 * hard edges are judged on the new triangles and stay hard. `error` is a fraction of the mesh radius. */
export async function simplifySoup(soup: Float32Array, ratio: number, error: number): Promise<Float32Array> {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const position = doc.createAccessor().setType("VEC3").setArray(new Float32Array(soup)).setBuffer(buffer);
  const prim = doc.createPrimitive().setAttribute("POSITION", position);
  doc.createScene().addChild(doc.createNode().setMesh(doc.createMesh().addPrimitive(prim)));
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error }));
  const p = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const pos = p.getAttribute("POSITION")!.getArray()!;
  const idx = p.getIndices()!.getArray()!;
  const out = new Float32Array(idx.length * 3);
  for (let i = 0; i < idx.length; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = pos[idx[i] * 3 + k];
  return out;
}
