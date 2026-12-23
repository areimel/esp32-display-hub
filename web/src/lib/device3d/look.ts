/**
 * The look shared by every device: lighting, motion, camera lens and a set of
 * named material presets. What belongs to one device (its materials by slot,
 * views, shadow, screen size) lives in devices/<id>.ts. Lengths are metres,
 * angles degrees.
 */

export interface MaterialLook {
  /** What the part is, in a few words. */
  note: string;
  color: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  opacity: number;
  /** How strongly the environment lights this part. */
  envMapIntensity: number;
  /** Strength of the generated bump texture (0 or absent = off). */
  grain?: number;
  /** Added to what is behind it instead of covering it: a pure reflection layer. */
  additive?: boolean;
  /** Index of refraction; sets the base reflectance (three's default is 1.5). */
  ior?: number;
  specularIntensity?: number;
}

const base: Omit<MaterialLook, "note" | "color"> = {
  roughness: 1,
  metalness: 0,
  clearcoat: 0,
  clearcoatRoughness: 0,
  opacity: 1,
  envMapIntensity: 0,
};

/** Glossy injection-moulded plastic in any colour (keys, buttons, shells). */
export const plastic = (color: string, note: string, over: Partial<MaterialLook> = {}): MaterialLook => ({
  ...base,
  note,
  color,
  roughness: 0.35,
  clearcoat: 0.2,
  clearcoatRoughness: 0.3,
  envMapIntensity: 0.7,
  ...over,
});

/** Bead-blasted matte plastic: a very fine satin bump, no sparkle. */
const matte = (color: string, note: string, over: Partial<MaterialLook> = {}): MaterialLook => ({
  ...base,
  note,
  color,
  roughness: 0.62,
  envMapIntensity: 1,
  grain: 0.012,
  ...over,
});

/** Reusable materials; a device's `materials` map picks one per GLB slot name. */
export const presets = {
  matteBlackPlastic: matte("#1c1c1f", "Matte bead-blasted black plastic: a very fine satin bump, no sparkle."),
  matteWhitePlastic: matte("#e6e4de", "Matte off-white plastic with a fine satin bump."),
  matteGreyPlastic: matte("#8b8d92", "Matte mid-grey plastic with a fine satin bump."),
  smokedPlastic: plastic("#262a31", "Smoked translucent plastic: glossy, see-through enough to show what is behind it.", {
    roughness: 0.2,
    clearcoat: 0.5,
    clearcoatRoughness: 0.1,
    opacity: 0.62,
    envMapIntensity: 0.9,
  }),
  glass: {
    ...base,
    note: "Glossy cover glass, flush with the rim. Added over the screen, so it only ever adds reflections of the room and never dims the pixels.",
    color: "#000000",
    roughness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    additive: true,
    envMapIntensity: 0.9,
    ior: 1.6,
    specularIntensity: 1,
  } satisfies MaterialLook,
  mask: {
    ...base,
    note: "The black border under the glass: an opaque matte disc just behind the screen.",
    color: "#030304",
    roughness: 0.9,
    envMapIntensity: 0.1,
  } satisfies MaterialLook,
  interior: {
    ...base,
    note: "The dark inside seen through openings: matte grey with a faint green PCB tint, no highlights.",
    color: "#1a211d",
  } satisfies MaterialLook,
  screen: {
    ...base,
    note: "The screen image as an unlit texture: exact pixel colours, no tone mapping.",
    color: "#ffffff",
  } satisfies MaterialLook,
  paper: {
    ...base,
    note: "E-ink: the same unlit texture, tinted to the grey-white of the panel instead of backlit white.",
    color: "#e9e7df",
  } satisfies MaterialLook,
};

/** Used for a GLB slot a device does not list. */
export const fallbackLook = presets.matteBlackPlastic;

export interface LightLook {
  note: string;
  color: string;
  intensity: number;
  /** Position relative to the device; the light points at the origin, so only the direction matters. */
  position: [number, number, number];
}

export const lighting = {
  /** PMREM of three's RoomEnvironment, for reflections and soft fill. */
  environment: {
    source: "RoomEnvironment",
    intensity: 0.7,
    blur: 0.02,
    /** One soft rectangular light added to the environment, so the glass shows a window. */
    softbox: { color: "#ffffff", strength: 0.9, size: [2.5, 1.5] as [number, number], position: [4, 2, 3] as [number, number, number] },
  },
  key: {
    note: "Warm key light from the upper left.",
    color: "#ffe3bd",
    intensity: 1.5,
    position: [-0.14, 0.16, 0.2],
  } satisfies LightLook,
  rim: {
    note: "Cool rim light from the back right.",
    color: "#9fcfe6",
    intensity: 2.0,
    position: [0.16, 0.05, -0.14],
  } satisfies LightLook,
  /** Tint of the soft pool under the device; its height, size and strength are per device. */
  shadowColor: "#000000",
  /** Neutral keeps saturated plastics saturated; AgX washed them out. */
  toneMapping: "Neutral" as const,
  exposure: 1,
};

export interface CameraPreset {
  note: string;
  yaw: number;
  pitch: number;
  /** Camera distance in metres. */
  distance: number;
}

export const VIEW_NAMES = ["hero", "front", "side", "back", "small"] as const;
export type ViewName = (typeof VIEW_NAMES)[number];

export const camera = { fov: 28, near: 0.02, far: 2 };

/** Motion: the entrance, the idle sway, the drag limits and the spring back. */
export const motion = {
  entrance: { fromYaw: -60, ms: 1200 },
  sway: { yaw: 3.5, pitch: 1.5, periodS: 7 },
  drag: { maxYaw: 70, maxPitch: 25, degPerPx: 0.4, keyDegPerS: 90 },
  /** Seconds for the pose to cover half the distance back to its target. */
  halfLifeS: { settle: 0.12, release: 0.22, view: 0.18 },
};

/** The most the renderer's pixel ratio may be. */
export const MAX_PIXEL_RATIO = 2;
