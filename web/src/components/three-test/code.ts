/** Code samples shown on the workbench page. */
export const screenHookCode = `import { canvasFeed, imageFeed } from "../lib/device3d/screenFeed";
import { viewerFor } from "../lib/device3d/registry";

const viewer = await viewerFor(host); // host: the [data-device3d-host] element
const [w, h] = device.screen.pixels;

// Draw your own UI: one unit is one panel pixel; return false if nothing changed.
viewer.setScreen(canvasFeed([w, h], device.screen.scale, (g, nowMs) => {
  g.fillStyle = "#141310";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#efebe0";
  g.fillText(String(Math.floor(nowMs / 1000)), 8, 20);
}));

// Back to the simulated PNG:
viewer.setScreen(await imageFeed(screenUrl, [w, h], device.screen.scale));`;

export const usageBig = `---
import Device3D from "../components/Device3D.astro";
---

<!-- Three-quarter view, up to 520 px wide -->
<Device3D device="sticks3" />`;

export const usageSmall = `<!-- Up to 240 px wide, nearly front-on -->
<Device3D device="sticks3" view="small" size="small" />

<!-- Another screen image, and what to say about it -->
<Device3D device="sticks3" screen={myImage} alt="its own status screen" />`;

export const addDevice = `1. models/<id>/model.yaml  the mesh sources and parts, then: npm run models <id>
2. src/lib/device3d/devices/<id>.ts  exports one DeviceLook (materials, views, screen)
3. docs/hardware/screens/<id>-status.png  optional; without it the panel is off`;
