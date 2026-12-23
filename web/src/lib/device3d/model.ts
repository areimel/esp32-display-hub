import {
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  type Group,
  type Material,
  type Mesh,
  Vector3,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { MaterialSet } from "./materials";

/** One GLB fetch and parse per URL, shared by every viewer on the page. */
const loads = new Map<string, Promise<Group>>();

export function loadModel(url: string): Promise<Group> {
  let load = loads.get(url);
  if (!load) {
    load = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url).then((gltf) => gltf.scene);
    load.catch(() => loads.delete(url));
    loads.set(url, load);
  }
  return load;
}

/** A private copy of the shared scene: own nodes, shared geometry. */
export const cloneModel = (source: Group): Group => source.clone(true);

/**
 * The grain bump needs UVs and a body has none, so they are made here:
 * box-projected (by dominant normal axis) from the positions, centred on the
 * bounding box and scaled so its longest side spans 0..1.
 */
function boxUv(geometry: BufferGeometry): Float32BufferAttribute {
  const p = geometry.getAttribute("position") as BufferAttribute;
  const n = geometry.getAttribute("normal") as BufferAttribute;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const c = box.getCenter(new Vector3());
  const span = Math.max(...box.getSize(new Vector3()).toArray()) || 1;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [ax, ay, az] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const [u, v] =
      ax >= ay && ax >= az
        ? [p.getY(i) - c.y, p.getZ(i) - c.z]
        : ay >= az
          ? [p.getX(i) - c.x, p.getZ(i) - c.z]
          : [p.getX(i) - c.x, p.getY(i) - c.y];
    uv[i * 2] = u / span + 0.5;
    uv[i * 2 + 1] = v / span + 0.5;
  }
  return new Float32BufferAttribute(uv, 2);
}

/** Replaces every mesh's material by slot name (the GLB material name); returns the meshes by slot. */
export function assignMaterials(root: Group, materials: MaterialSet): Map<string, Mesh> {
  const meshes = new Map<string, Mesh>();
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const slot = (mesh.material as Material).name;
    if (materials.look(slot).grain && !mesh.geometry.getAttribute("uv")) {
      // Clone first: the geometry is shared between clones of the model.
      mesh.geometry = mesh.geometry.clone();
      mesh.geometry.setAttribute("uv", boxUv(mesh.geometry));
    }
    mesh.material = materials.make(slot);
    meshes.set(slot, mesh);
  });
  return meshes;
}
