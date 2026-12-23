import { presets, plastic } from "../look";
import type { DeviceLook } from "../types";

const shell = plastic("#c4c5c8", "Light grey matte shell (M5Stack lists the shell as grey).", { roughness: 0.6, clearcoat: 0, envMapIntensity: 1 });

/** M5Stack PaperMono: a 62 x 101 x 8 mm grey e-paper device with three side buttons. */
export const papermono: DeviceLook = {
  id: "papermono",
  name: "M5Stack PaperMono",
  glb: "models/papermono.glb",
  aspect: 1.5,
  label: (screen) =>
    `3D model of the M5Stack PaperMono, a slim grey e-paper device with three buttons on its top edge, lying in landscape${screen ? `, showing ${screen}` : ""}. Drag or use the arrow keys to turn it.`,
  materials: {
    body: shell,
    "key-a": shell,
    "key-b": shell,
    power: plastic("#e2452f", "Power button: red injection-moulded plastic, as in M5Stack's product photo."),
    mask: plastic("#dcdcd8", "The pale frame around the e-paper module.", { roughness: 0.6, clearcoat: 0, envMapIntensity: 0.8 }),
    nfc: plastic("#0c0c0e", "The black NFC pad on the back.", { roughness: 0.5, clearcoat: 0.1 }),
    screen: presets.paper,
  },
  views: {
    hero: { note: "Three-quarter view from the left, a little from above.", yaw: 28, pitch: 10, distance: 0.27 },
    front: { note: "Straight on, for reading the screen.", yaw: 0, pitch: 0, distance: 0.26 },
    side: { note: "From above, to see the buttons on the top edge.", yaw: 0, pitch: 60, distance: 0.26 },
    back: { note: "From behind.", yaw: 180, pitch: 6, distance: 0.27 },
    small: { note: "Close and nearly front-on, for the small viewer.", yaw: -12, pitch: 6, distance: 0.26 },
  },
  shadow: { y: -0.032, size: 0.12, opacity: 0.35 },
  screen: { pixels: [800, 480], scale: 1, mono: true },
};
