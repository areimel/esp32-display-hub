import {
  AgXToneMapping,
  ACESFilmicToneMapping,
  Color,
  NeutralToneMapping,
  CanvasTexture,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  type WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { camera, lighting, type LightLook } from "./look";
import type { DeviceLook } from "./types";

export const toneMappings = { AgX: AgXToneMapping, ACES: ACESFilmicToneMapping, Neutral: NeutralToneMapping };

/** Sets the renderer's tone mapping from look.ts. */
export function configureRenderer(renderer: WebGLRenderer): void {
  renderer.toneMapping = toneMappings[lighting.toneMapping];
  renderer.toneMappingExposure = lighting.exposure;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
}

export const createCamera = () =>
  new PerspectiveCamera(camera.fov, 1, camera.near, camera.far);

function directional(look: LightLook): DirectionalLight {
  const light = new DirectionalLight(look.color, look.intensity);
  light.position.set(...look.position);
  return light;
}

/** The one soft rectangular light of the environment, facing the origin. */
function softbox(): Mesh {
  const { color, strength, size, position } = lighting.environment.softbox;
  const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), toneMapped: false });
  const box = new Mesh(new PlaneGeometry(size[0], size[1]), material);
  box.position.set(...position);
  box.lookAt(0, 0, 0);
  return box;
}

/** A soft elliptical pool: white-to-clear radial gradient, tinted by the material. */
function shadowTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export interface Stage {
  scene: Scene;
  dispose(): void;
}

/** The reflections, the two lights and the contact shadow; the device is added by the caller. */
export function createStage(renderer: WebGLRenderer, shadowLook: DeviceLook["shadow"]): Stage {
  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  room.add(softbox());
  const env = pmrem.fromScene(room, lighting.environment.blur);
  scene.environment = env.texture;
  scene.environmentIntensity = lighting.environment.intensity;
  pmrem.dispose();

  scene.add(directional(lighting.key), directional(lighting.rim));

  const { y, size, opacity } = shadowLook;
  const color = lighting.shadowColor;
  const map = shadowTexture();
  const material = new MeshBasicMaterial({
    map,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
  });
  const geometry = new PlaneGeometry(size, size);
  const shadow = new Mesh(geometry, material);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = y;
  shadow.renderOrder = -1;
  scene.add(shadow);

  return {
    scene,
    dispose() {
      env.dispose();
      map.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}
