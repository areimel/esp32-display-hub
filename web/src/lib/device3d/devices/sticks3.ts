import { presets, plastic } from "../look";
import type { DeviceLook } from "../types";

const orange = "#f27d20";

/**
 * M5Stack StickS3: a small orange stick. The model lies on its side as the firmware
 * uses it (boards.yaml rotation 1), so the 240x135 screen reads upright. The vendor STL
 * has no separate side buttons or USB-C part, so only the front button is its own slot.
 */
export const sticks3: DeviceLook = {
  id: "sticks3",
  name: "M5Stack StickS3",
  glb: "models/sticks3.glb",
  aspect: 1.4,
  label: (screen) =>
    `3D model of the M5Stack StickS3, a small orange stick lying on its side with a landscape screen and a front button${screen ? `, showing ${screen}` : ""}. Drag or use the arrow keys to turn it.`,
  materials: {
    body: plastic(orange, "Back cover: orange injection-moulded plastic."),
    shell: plastic(orange, "Front shell with the display opening: orange injection-moulded plastic."),
    "key-a": plastic("#f58f33", "Front button A: orange plastic, a little lighter than the shell."),
    glass: presets.glass,
    mask: presets.mask,
    interior: presets.interior,
    screen: presets.screen,
  },
  glassSlots: ["glass"],
  views: {
    hero: { note: "Three-quarter view from the front left and a little above.", yaw: 26, pitch: 9, distance: 0.135 },
    front: { note: "Straight on, for reading the screen.", yaw: 0, pitch: 0, distance: 0.14 },
    side: { note: "From the right, to see the thickness and the open end.", yaw: 72, pitch: 6, distance: 0.15 },
    back: { note: "From behind.", yaw: 180, pitch: 6, distance: 0.15 },
    small: { note: "Close and nearly front-on, for the small viewer.", yaw: -14, pitch: 6, distance: 0.15 },
  },
  shadow: { y: -0.0135, size: 0.075, opacity: 0.35 },
  screen: { pixels: [240, 135], scale: 2 },
};
