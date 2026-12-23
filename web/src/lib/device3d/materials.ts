import {
  AdditiveBlending,
  CanvasTexture,
  NormalBlending,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NearestFilter,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  type Material,
  type Texture,
} from "three";
import { fallbackLook, type MaterialLook } from "./look";
import type { DeviceLook } from "./types";

/**
 * A small tiling noise for the body's bump: random bytes blurred once over a
 * wrapping 3 x 3 neighbourhood, so it reads as a fine satin tooth, not static.
 */
export function grainTexture(size = 128): DataTexture {
  const noise = new Float32Array(size * size);
  let seed = 12345;
  for (let i = 0; i < noise.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    noise[i] = seed >>> 24;
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          sum += noise[((y + dy + size) % size) * size + ((x + dx + size) % size)];
        }
      }
      const v = sum / 9;
      data.set([v, v, v, 255], (y * size + x) * 4);
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.repeat.set(8, 8);
  tex.needsUpdate = true;
  return tex;
}

/** The screen's texture: the canvas, exact colours, hard pixels when enlarged. */
export function screenTexture(canvas: HTMLCanvasElement, mono = false): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = NearestFilter;
  // A big panel shown small would shimmer unfiltered; 1-bit panels stay crisp.
  tex.minFilter = mono ? NearestFilter : LinearMipmapLinearFilter;
  tex.generateMipmaps = !mono;
  return tex;
}

function physical(look: MaterialLook, grain: DataTexture | null): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: look.color,
    roughness: look.roughness,
    metalness: look.metalness,
    clearcoat: look.clearcoat,
    clearcoatRoughness: look.clearcoatRoughness,
    envMapIntensity: look.envMapIntensity,
    transparent: look.opacity < 1 || !!look.additive,
    blending: look.additive ? AdditiveBlending : NormalBlending,
    opacity: look.opacity,
  });
  if (look.grain && grain) {
    m.bumpMap = grain;
    m.bumpScale = look.grain;
  }
  if (look.ior !== undefined) m.ior = look.ior;
  if (look.specularIntensity !== undefined) m.specularIntensity = look.specularIntensity;
  return m;
}

const warned = new Set<string>();

export interface MaterialSet {
  /** The look for a slot; an unlisted slot gets matte black and one console warning. */
  look(slot: string): MaterialLook;
  make(slot: string): Material;
  /** Shows another canvas on the screen. */
  setScreen(canvas: HTMLCanvasElement): void;
  /** Re-uploads the screen canvas after it changed. */
  touchScreen(): void;
  dispose(): void;
}

/** One material per slot of the device, plus the textures they own. */
export function createMaterials(device: DeviceLook, canvas: HTMLCanvasElement): MaterialSet {
  const grain = grainTexture();
  const made: Material[] = [];
  const glass = new Set(device.glassSlots);
  let screen: Texture = screenTexture(canvas, device.screen.mono);
  let screenMaterial: MeshBasicMaterial | null = null;
  const look = (slot: string): MaterialLook => {
    const found = device.materials[slot];
    if (found) return found;
    if (!warned.has(slot)) {
      warned.add(slot);
      console.warn(`3D device "${device.id}": no material for slot "${slot}", using matte black.`);
    }
    return fallbackLook;
  };
  const make = (slot: string): Material => {
    const l = look(slot);
    let m: Material;
    if (slot === "screen") {
      m = screenMaterial = new MeshBasicMaterial({ map: screen, color: l.color, toneMapped: false });
    } else {
      const p = physical(l, grain);
      if (glass.has(slot) || l.additive) p.depthWrite = false;
      m = p;
    }
    m.name = slot;
    made.push(m);
    return m;
  };
  return {
    look,
    make,
    setScreen(next) {
      const old = screen;
      screen = screenTexture(next, device.screen.mono);
      if (screenMaterial) {
        screenMaterial.map = screen;
        screenMaterial.needsUpdate = true;
      }
      old.dispose();
    },
    touchScreen() {
      screen.needsUpdate = true;
    },
    dispose() {
      for (const m of made) m.dispose();
      grain.dispose();
      screen.dispose();
    },
  };
}
