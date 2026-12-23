import { presets, plastic } from "../look";
import type { DeviceLook } from "../types";

/** M5Stack StopWatch: a 48 mm round watch with three side buttons. */
export const stopwatch: DeviceLook = {
  id: "stopwatch",
  name: "M5Stack StopWatch",
  glb: "models/stopwatch.glb",
  aspect: 1,
  label: (screen) =>
    `3D model of the M5Stack StopWatch, a round black device with three coloured side buttons${screen ? `, showing ${screen}` : ""}. Drag or use the arrow keys to turn it.`,
  materials: {
    body: presets.matteBlackPlastic,
    "key-a": plastic("#f2b01e", "Key A: yellow-orange injection-moulded plastic."),
    "key-b": plastic("#2b7fd4", "Key B: blue injection-moulded plastic."),
    power: plastic("#e2392c", "Power button: red injection-moulded plastic."),
    glass: presets.glass,
    mask: presets.mask,
    interior: presets.interior,
    screen: presets.screen,
  },
  glassSlots: ["glass"],
  views: {
    hero: { note: "Three-quarter view that turns the left edge toward the camera (keys A and power), a little from above.", yaw: 26, pitch: 9, distance: 0.165 },
    front: { note: "Straight on, for reading the screen.", yaw: 0, pitch: 0, distance: 0.14 },
    side: { note: "From the right, to see the keys on the edge.", yaw: 72, pitch: 6, distance: 0.15 },
    back: { note: "From behind.", yaw: 180, pitch: 6, distance: 0.15 },
    small: { note: "Close and nearly front-on, for the small viewer.", yaw: -14, pitch: 6, distance: 0.15 },
  },
  shadow: { y: -0.031, size: 0.065, opacity: 0.35 },
  screen: { pixels: [466, 466], scale: 1, round: true },
};
