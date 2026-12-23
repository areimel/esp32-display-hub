import { presets, plastic } from "../look";
import type { DeviceLook } from "../types";

/** M5Stack StackChan (K151): a desktop robot, a CoreS3 face on a 54 mm head that pans and tilts on a dark base. */
export const stackchan: DeviceLook = {
  id: "stackchan",
  name: "M5Stack StackChan",
  glb: "models/stackchan.glb",
  aspect: 1,
  label: (screen) =>
    `3D model of the M5Stack StackChan, a small desktop robot: a pale grey cube head with a black glass screen face, on a grey servo body and a dark grey base${screen ? `, showing ${screen}` : ""}. Drag or use the arrow keys to turn it.`,
  materials: {
    shell: plastic("#dcdddf", "Head shell: matte pale grey plastic.", { roughness: 0.6, clearcoat: 0, envMapIntensity: 1 }),
    frame: plastic("#f2f3f3", "The CoreS3 front frame: glossy white plastic around the black glass."),
    body: plastic("#c9cbcd", "Servo body: light grey plastic under the head."),
    cover: plastic("#6f7278", "Battery cover on the back of the servo body: mid grey plastic."),
    base: plastic("#5f6268", "Base: dark grey plastic.", { roughness: 0.55, clearcoat: 0.05 }),
    "base-cover": plastic("#54575d", "Base bottom plate: dark grey plastic.", { roughness: 0.6, clearcoat: 0 }),
    light: plastic("#7fd3d8", "Light guide bars on the head's top edges: translucent cyan.", {
      roughness: 0.25,
      clearcoat: 0.4,
      opacity: 0.85,
    }),
    glass: presets.glass,
    mask: presets.mask,
    interior: presets.interior,
    screen: presets.screen,
  },
  glassSlots: ["glass"],
  views: {
    hero: { note: "Three-quarter view a little from above, turned to show the robot's right side with the CoreS3 ports, as in M5Stack's product photo.", yaw: 28, pitch: 12, distance: 0.22 },
    front: { note: "Straight on, for reading the face.", yaw: 0, pitch: 0, distance: 0.2 },
    side: { note: "From the robot's right: the CoreS3 ports, the vents and the light guide on the head's top edge.", yaw: 72, pitch: 8, distance: 0.22 },
    back: { note: "From behind: the open back of the head and the battery cover.", yaw: 180, pitch: 10, distance: 0.22 },
    small: { note: "Close and nearly front-on, for the small viewer.", yaw: -16, pitch: 8, distance: 0.21 },
  },
  shadow: { y: -0.0347, size: 0.1, opacity: 0.35 },
  screen: { pixels: [320, 240], scale: 2 },
};
