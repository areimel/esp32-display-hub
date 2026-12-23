# 3D device models

The site can show a device as a 3D model on a turntable, with the simulated
status screen on its display. The home page hero uses it for the boards in the
line-up that have a model. This page is the guide to using it, adding a device
and taking it out. The model pipeline's key-by-key reference is in
[../../web/models/README.md](../../web/models/README.md). Credits and licences
are in [../../CREDITS.md](../../CREDITS.md).

## What it is, and what it is not

- It is the vendor's published mesh (an STL from M5Stack's `M5_Hardware`
  repository), cleaned up and compressed into a GLB, drawn with Three.js.
- The screen on the model is a simulated render from
  [`firmware/scripts/sim.py`](simulation.md): the real display code on a software canvas.
  It is not a photo and it is not proof of display rendering. Panel colours,
  brightness, refresh and touch are not shown.
- Colours of the shell and keys are chosen by hand from vendor pictures and
  specs. They are not checked against hardware.
- A model does not make a board supported. Compile success is still the only
  claim for the boards that have not run ([../boards.md](../boards.md#what-is-verified)).
- A preview-only device is not a supported board. It has no PlatformIO env, no
  row in `firmware/boards/boards.yaml`, and is never packaged into the installer or
  `index.json`. Do not describe it as a target.
- Without WebGL or JavaScript, or if the GLB fails to load, visitors see the
  flat 2D screen instead.

## Devices

| Id | Device | Kind | Screen (pixels) | GLB | Source mesh |
|---|---|---|---|---|---|
| `sticks3` | M5Stack Stick-S3 | board | 240x135 | 82 KiB | `K150_StickS3/Structures/StickS3.stl` |
| `stopwatch` | M5Stack StopWatch | board | 466x466 round | 103 KiB | `C152_StopWatch/Structures/StopWatch.stl` |
| `cardputer` | M5Stack Cardputer-Adv | preview only | 240x135 | 348 KiB | `K132-Adv_Cardputer-Adv/Structures/Cardputer-Adv.stl` |
| `papermono` | M5Stack PaperMono | preview only | 800x480 mono, landscape | 46 KiB | `C153_PaperMono/Structures/PaperMono.stl` |
| `stackchan` | M5Stack StackChan | preview only | 320x240 | 316 KiB | seven files in `K151_StackChan/Structures/` and `K128_CoreS3/Structures/CoreS3.stl` (see [CREDITS.md](../../CREDITS.md)) |

Sizes are the committed files in `web/public/models/`, in KiB rounded. All
sources are MIT licensed by M5Stack.

The two boards take their screen from the normal simulator render, which comes
from `firmware/boards/boards.yaml`. The preview-only devices take it from
`web/models/<id>/model.yaml` (`screen`), because no board row exists for them.

## Where each piece lives

| Piece | File |
|---|---|
| Mesh sources, parts, orientation, screen pixels | `web/models/<id>/model.yaml` |
| The built model (committed) | `web/public/models/<id>.glb` |
| Materials, camera views, shadow, canvas scale | `web/src/lib/device3d/devices/<id>.ts` |
| The screen image | `docs/hardware/screens/<id>-status.png` |
| Shared lighting, material presets | `web/src/lib/device3d/look.ts` |
| The page component | `web/src/components/Device3D.astro` |
| The workbench | `web/src/pages/three-js-test.astro` |

Downloaded meshes are cached by sha256 in `web/models/.cache/`, which is
gitignored. Builds are deterministic: the same inputs give a byte-identical GLB.

## Use it in a page

```astro
---
import Device3D from "../components/Device3D.astro";
---

<Device3D device="sticks3" />
<Device3D device="sticks3" view="small" size="small" />
<Device3D device="sticks3" screen={myImage} alt="its own status screen" />
```

`device` is an id from `web/src/lib/device3d/devices/`. `screen` defaults to the
committed `docs/hardware/screens/<id>-status.png`; with no image the panel is
dark. `view` is one of `hero`, `front`, `side`, `back` and `small`. `size` is
`hero` or `small`. `aspect` overrides the box's width over height. `alt` says what the screen shows and becomes part of the
spoken description. The viewer loads when the element nears the viewport.

The hero decides for itself. Its caption adds a line about M5Stack's models once a
viewer is ready. `splitLineup()` in `web/src/lib/lineup.ts` makes an
entry of `lineup` in `web/src/content/site.ts` live when its id has a
registered device and a committed screen render, up to two at a time because
phones have few WebGL contexts. The rest stay flat. Add `flat: true` to an
entry to keep it flat. An entry with no render is left out.

## Show your own firmware UI

By default the screen is the still PNG (`imageFeed`). A project that wants its
real UI on the model, animated, can draw it in JavaScript. A page script gets
the viewer for the element and hands it a canvas feed:

```ts
import { canvasFeed, imageFeed } from "../lib/device3d/screenFeed";
import { viewerFor } from "../lib/device3d/registry";

const viewer = await viewerFor(host); // host: the [data-device3d-host] element
const [w, h] = device.screen.pixels;

// One unit is one panel pixel. Return false if nothing changed.
viewer.setScreen(canvasFeed([w, h], device.screen.scale, (g, nowMs) => {
  g.fillStyle = "#141310";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#efebe0";
  g.fillText(String(Math.floor(nowMs / 1000)), 8, 20);
}));

// Back to the simulated PNG:
viewer.setScreen(await imageFeed(screenUrl, [w, h], device.screen.scale));
```

With reduced motion the time passed to `draw` stays 0, so animations show their
first frame. This is your drawing code, not the firmware: it can drift from what
the device really draws. The working demo is under "The screen, flat" on
`/three-js-test`.

## Add a device

Works for any vendor that publishes a mesh. No change to shared code.

1. Make `web/models/<id>/model.yaml`: copy `web/models/stopwatch/`, fill in
   `sources` (URL or file, sha256, licence, author, page), the orientation, the
   parts and the `screen` size. Measure the mesh with
   `npm run models -- --inspect <url|file|id>`. Every key is in
   [../../web/models/README.md](../../web/models/README.md).
2. Build it from `web/`: `npm run models <id>`. It writes
   `web/public/models/<id>.glb`. Commit the GLB.
   A device built from several files (StackChan: seven K151 files, each with an
   `offset` and `rotate`, plus the CoreS3 front frame) lists them all under
   `sources` and picks a part per file with `file:`. The keys are in the
   [model README](../../web/models/README.md#several-files-and-local-files); the
   comments in `web/models/stackchan/model.yaml` explain how the files were fitted.
3. Add `web/src/lib/device3d/devices/<id>.ts` exporting one `DeviceLook`:
   material by GLB slot name, the five views, shadow height, and `screen`
   (`pixels`, `scale`, `mono?`, `round?`). Copy `sticks3.ts` or `papermono.ts`.
   The file registers itself; there is no list to edit.
4. Render its screen. Run these commands from `firmware/`.
   - A board: build it as in [../boards.md](../boards.md#add-a-board), run
     `.venv/bin/python scripts/sim.py <id>` and copy `firmware/.pio/sim/<id>-status.png`
     to `docs/hardware/screens/`.
   - A preview-only device: run `.venv/bin/python scripts/sim.py --models <id>`.
     It renders at `screen.pixels` from the yaml, checks the size, and copies
     the PNG to `docs/hardware/screens/<id>-status.png`. The footer shows the
     model id rather than a board name.
5. Run `npm test` in `web/`. `tests/devices.test.ts` tells you if `model.yaml`,
   the GLB and the look file disagree: ids, screen pixels, `round` and `mono`,
   and a material for every slot.
6. Check it on `/three-js-test` (`npm run dev` in `web/`). The device switcher
   lists every registered device; `?device=<id>&view=<name>` links a state. Look
   at all five views, the materials, and that the screen is upright.
7. Add the credit to [../../CREDITS.md](../../CREDITS.md).
8. To put it in the hero, add it to `lineup` in `web/src/content/site.ts`. Do
   that only for a board the firmware builds. A preview-only device belongs on the
   workbench or in your own page, labelled as a preview.

Before committing a GLB, check the licence of the mesh. A mesh with no licence,
or one that forbids redistribution or changes, must not be committed in built
form.

## Other brands

Any vendor mesh works if you can get an STL: a URL in `sources[].url`, or a
file in `web/models/<id>/` named by `sources[].path`. STEP, OBJ and 3MF must be
exported to STL first (FreeCAD, Fusion, MeshLab, Blender). To read another
format, add a parser to `parseMesh` in `web/scripts/models/mesh.ts`; it returns
a triangle soup and nothing else changes. Record the licence, author and page
in the yaml and in `CREDITS.md`.

## Take it out of a fork

To stop showing 3D without deleting anything, set `flat: true` on each
`lineup` entry in `web/src/content/site.ts`. The hero then draws flat screens
only. The workbench and the GLBs are still built.

To remove the feature:

1. In `web/src/components/Hero.astro`, remove the `Device3D` import, the
   imports from `lib/device3d/`, the shadow-baseline code and the `lineup-live`
   block; draw every entry as a flat `DeviceScreen`. `splitLineup()` and
   `tests/lineup.test.ts` can go too.
2. Delete `web/src/components/Device3D.astro`, `web/src/components/three-test/`,
   `web/src/pages/three-js-test.astro`, `web/src/lib/device3d/`,
   `web/src/styles/device3d.css` and `web/src/styles/three-test.css`.
3. Delete `web/models/`, `web/scripts/models/`, `web/public/models/` and
   `web/tests/models*.test.ts`, and the `models` script in `web/package.json`.
4. Remove `three`, `@types/three`, `@gltf-transform/*` and `meshoptimizer` from
   `web/package.json` and refresh the lockfile with `npm install`.
5. Remove `lineupModelNote` from `site.ts`, the `--models` option and
   `firmware/scripts/tests/test_sim_models.py` if you do not need preview renders, and
   `CREDITS.md` entries for meshes you no longer ship.
6. Run `npm run check`, `npm test` and `npm run build` in `web/`.

## Limits and honesty notes

- The Stick-S3 model is the vendor file as published. It has no separate side
  buttons or USB-C part, so only the front button is its own slot. The model
  lies on its side as the firmware's rotation does; which long side is "up" in
  that rotation is not verified on hardware. The back cover has a round hole
  and an open end; a dark wall is added behind them so they do not show the page.
- The PaperMono panel is 480x800 in portrait (shown here in landscape at 800x480). The status layout targets
  landscape and clips at 480x800, so the model lies on its side with an 800x480
  render. Which landscape way round real firmware would use is not observed.
- The Cardputer-Adv shell colours are not checked against a photo. The vendor
  STL holds an assembled copy and an exploded copy; only the assembled one is
  kept.
- StackChan is seven of M5Stack's ten K151 files. They do not share an origin
  (M5Stack laid the groups out side by side), so each has an offset and rotation
  worked out from mating features, not from an assembly file. Three internal
  parts (servo arm, bearing fixture, servo cover) are left out.
- The StackChan display frame is borrowed from M5Stack's CoreS3 model; its
  screen, border and glass are generated. The head is open at the back, so the
  rear view shows internals.
- The screen planes, mask and glass are generated shapes at measured positions,
  not part of the vendor mesh.
- Geometry is simplified and compressed with meshopt (positions at 14 bits).
  It is a likeness, not a drawing to measure from.
- Hardware behavior stays pending unless observed. A 3D render does not change
  the checks in [../../TODO.md](../../TODO.md).
