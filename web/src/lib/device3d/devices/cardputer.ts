import { presets, plastic } from "../look";
import type { DeviceLook } from "../types";

/** M5Stack Cardputer-Adv: an 84 mm wide card-sized computer with a 56-key keyboard and a 1.14 inch screen. */
export const cardputer: DeviceLook = {
  id: "cardputer",
  name: "M5Stack Cardputer-Adv",
  glb: "models/cardputer.glb",
  aspect: 1.5,
  label: (screen) =>
    `3D model of the M5Stack Cardputer-Adv, a card-sized computer with a small landscape screen at the upper right and a 56-key keyboard below${screen ? `, showing ${screen}` : ""}. Drag or use the arrow keys to turn it.`,
  materials: {
    front: plastic("#d9d8d3", "Front shell: light grey injection-moulded plastic."),
    back: plastic("#c9c8c3", "Back shell: light grey injection-moulded plastic."),
    keys: plastic("#8f9195", "Key caps: grey plastic, merged into one part (no legends)."),
    bezel: plastic("#26272a", "Screen surround: dark plastic."),
    details: plastic("#e07a1f", "Small parts: orange accent plastic."),
    glass: presets.glass,
    mask: presets.mask,
    interior: presets.interior,
    screen: presets.screen,
  },
  glassSlots: ["glass"],
  views: {
    hero: { note: "Three-quarter view from the lower left, a little from above.", yaw: 24, pitch: 12, distance: 0.23 },
    front: { note: "Straight on, for reading the screen.", yaw: 0, pitch: 0, distance: 0.21 },
    side: { note: "From the right, to see the thickness.", yaw: 72, pitch: 6, distance: 0.23 },
    back: { note: "From behind.", yaw: 180, pitch: 8, distance: 0.23 },
    small: { note: "Nearly front-on, for the small viewer.", yaw: -12, pitch: 10, distance: 0.24 },
  },
  shadow: { y: -0.0275, size: 0.11, opacity: 0.35 },
  screen: { pixels: [240, 135], scale: 2 },
};
