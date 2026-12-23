# 3D device previews (Three.js) for the template site

Date: 2026-12-18. Status: approved.

## Context

The template's site shows boards as flat simulator screenshots. Tea Pet Gadget
(`~/code_projects/hardware-projects/tea-pet-gadget/web`) already has a working
3D preview: an STL-to-GLB pipeline, a Three.js viewer that shows the firmware
screen on the model, and a `/three-js-test` workbench page. It is built for one
device (the StopWatch) and one screen source (Tea Pet's canvas UI).

**Outcome:** the same feature lives in this template, generalised so any device
is "a `model.yaml` plus a look entry", with five M5Stack models prebuilt
(StopWatch, Stick-S3, Cardputer-Adv, PaperMono, StackChan), and usable for
other brands that publish a mesh file.

**Decided with the user**

- Screen: the simulator PNG is the default texture; the viewer also takes a
  canvas-drawing hook so a later project can animate its screen.
- Cardputer-Adv, PaperMono and StackChan are **3D preview only**: no envs, no
  `boards.yaml` rows, no installer entries, no hardware claims.
- Placement: the workbench page, plus the hero line-up goes 3D for boards that
  have a model (flat screen stays as the fallback and for the rest).
- Cardputer variant: Cardputer-Adv (`K132-Adv`).

**Found during research**

- Branch `feat/three-js-device-previews` is already checked out and clean.
- All STLs exist in `m5stack/M5_Hardware` (MIT, Copyright M5Stack):
  `K150_StickS3/StickS3.stl` (0.7 MB), `K132-Adv_Cardputer-Adv` (6.8 MB),
  `C153_PaperMono` (0.4 MB), `C152_StopWatch` (0.9 MB), and `K151_StackChan`
  as **10 separate STLs**.
- The Tea Pet pipeline cannot yet do three things these need: rectangular
  screens (it only makes discs), more than one source file per model, and mesh
  simplification (a 6.8 MB STL would give a multi-MB GLB).
- The viewer's look (`look.ts`), slots and label are StopWatch-specific.

## Approach

Copy the Tea Pet code, then generalise at three seams. Alternatives rejected:
copying it unchanged and forking per device (five near-copies of `look.ts` and
the component), and converting models by hand in Blender (not repeatable, and
no path for the next device).

### 1. Pipeline: `web/scripts/models/`, `web/models/<id>/model.yaml`

Copy all nine scripts, `models/README.md`, `models/stopwatch/model.yaml` and
`tests/models.test.ts`. Then extend, keeping strict validation with key paths:

- `source` becomes a list `sources: [{url | path, sha256, ...}]`, each with an
  optional `offset`/`rotate` so separate files can be assembled (StackChan).
  `path` is a local file, which is how non-M5Stack devices come in. `parts[].pick`
  gains an optional `file` to name the source it picks from.
- Loader chosen by file extension behind one `parseMesh()` seam. STL only in
  this session; the README says where OBJ/3MF would plug in. STEP is out of
  scope (needs a CAD kernel): the README says to export STL first.
- New `rects` list beside `discs` (center, width, height, optional corner
  radius, facing, uv) for rectangular screens, glass and masks. Shared
  flat-shape code in `geometry.ts`; do not fold discs into rects.
- Optional `simplify: {ratio, error}` using `@gltf-transform/functions`
  `weld` + `simplify` with `meshoptimizer`. Target: each GLB at or under about
  400 KB; the build prints size and fails over a `maxKiB` budget in the yaml.
- New `screen: {pixels: [w, h], round, mono}` in `model.yaml`: the device's
  screen in pixels, used for the preview render and the texture aspect.
- GLBs are committed in `web/public/models/`; `web/models/.cache/` is ignored.

### 2. Viewer: `web/src/lib/device3d/`, `Device3D.astro`

Copy `input, pose, stage, model, mount, registry, viewer, materials, types`
and `device3d.css`. Changes:

- Split `look.ts`: shared `lighting`, `motion`, material presets (matte
  plastic, glossy key, glass, mask, interior, screen, e-ink paper) stay in
  `look.ts`; per-device data goes in `devices/<id>.ts` (slot-to-material map,
  camera views and distances, shadow size, spoken label), collected by
  `devices/index.ts`. Slots become strings checked against the device entry
  instead of a fixed union.
- `screenFeed.ts` becomes an interface `{canvas, frame(now): boolean}` with two
  makers: `imageFeed(url)` (the default; draws the PNG once) and
  `canvasFeed(draw)` (the hook). `Device3DViewer` drops `setSteeps`, gains
  `setScreen(feed)`. No Tea Pet `lib/screen/` code is copied.
- `Device3D.astro` props: `device` (model id), `screen?` (image; defaults to
  `screenFor(id)` from `web/src/lib/screens.ts`), `view`, `size`. Fallback
  slot is the existing `DeviceScreen.astro`. Mono/e-ink devices use the paper
  material and no glass reflections.
- New deps, pinned as in Tea Pet: `three` 0.187.0, `yaml` 2.9.1,
  `@types/three`, `@gltf-transform/{core,extensions,functions}` 4.5.1, plus
  `meshoptimizer`. Add `"models"` npm script.

### 3. Screens for preview-only devices

`scripts/sim.py` gets `--models`: for each `web/models/<id>/model.yaml` whose id
is not a board, render the status screen at `screen.pixels` and write
`docs/hardware/screens/<id>-status.png`. Board ids keep using `boards.yaml`
(one home per fact). If the sim binary needs a known `SIM_BOARD`, build it with
a generic board and pass the size on the command line as it already does. The
sticks3 baseline must stay byte-identical. Screen sizes for PaperMono and
StackChan are looked up in M5Stack's docs, not guessed.

### 4. Site

- `/three-js-test` (noindex, unlinked): copy the page, `three-test.css` and the
  five `three-test/` components. `ViewerLab` swaps the tea selector for a
  device switcher; `ModelFacts`, `MaterialSwatches` read the chosen device;
  add a small "custom screen" demo that exercises `canvasFeed`.
- Hero: `Hero.astro` renders `Device3D` for line-up entries with a model and
  `DeviceScreen` otherwise. At most two live WebGL viewers in the hero
  (Stick-S3 and StopWatch); mounting stays lazy. Caption keeps saying the
  screens are simulated and adds that the shells are M5Stack's models.
- Preview-only devices appear on the workbench only, labelled as previews.
- Design: keep the site's existing tokens and type; the 3D hero is the one
  bold element, everything else stays quiet. Respect reduced motion (already
  in the viewer), keyboard turning, visible focus.

### 5. Docs

`docs/hardware/3d-models.md` (add a device, other brands, the screen hook),
`CREDITS.md` (new; M5Stack MIT notice), `docs/new-project-checklist.md`,
`docs/testing.md`, `README.md` pointer (stay under 250 lines) and `AGENTS.md`
(module boundary + source-of-truth rows for `model.yaml` and `devices/*.ts`).
Every source file stays at or under 300 lines.

## Team and order

Medium team, Fable session, about 8 subagents in 3 waves. Each owns distinct
files.

| Wave | # | Model | Assignment | Owns |
|---|---|---|---|---|
| 1 | 1 | Sonnet | Copy + extend pipeline (sources, rects, simplify, screen) with tests | `web/scripts/models/*`, `web/tests/models.test.ts`, `web/package.json` |
| 1 | 2 | Sonnet | Copy + generalise viewer, feeds, `Device3D.astro`, StopWatch entry | `web/src/lib/device3d/*`, `Device3D.astro`, `device3d.css` |
| 1 | 3 | Haiku | `sim.py --models` + Python test | `scripts/sim.py`, `scripts/tests/` |
| 2 | 4-7 | Sonnet x4 | One device each: measure the STL, write `model.yaml`, build GLB, device look entry, render its screen | `web/models/<id>/`, `devices/<id>.ts`, its GLB and PNG |
| 2 | 8 | Sonnet | Workbench page and components | `three-js-test.astro`, `three-test/*`, `three-test.css` |
| 3 | 9 | Sonnet | Hero integration | `Hero.astro`, `site.ts`, `boards.css` |
| 3 | 10 | Haiku | Docs and credits | `docs/*`, `CREDITS.md`, `AGENTS.md`, `README.md` |

I integrate between waves, register devices in `devices/index.ts`, and review
each model in the browser. StackChan is the risky one: if its ten files do not
share an assembly origin, its agent reports the measured offsets, and the
fallback is main body + base only, said plainly in the docs.

## Commits

Large: 5 to 10+ checkpoints on `feat/three-js-device-previews`, tagged with the
session slug, files staged by name, required trailers, no push without a yes.

1. Design doc: `docs/superpowers/specs/2026-12-18-3d-device-previews-design.md`
2. Model pipeline copied and extended, with tests and the StopWatch GLB
3. Viewer and `Device3D` component, generalised, with the screen feeds
4. `sim.py --models` and the preview screens
5. Stick-S3 model 6. Cardputer-Adv 7. PaperMono 8. StackChan
9. Workbench page
10. Hero line-up in 3D
11. Docs, credits, `AGENTS.md`

## Verification

- `cd web && npm ci && npm run models` rebuilds all five GLBs from cached STLs
  with matching sha256 and within the size budget; rerun gives identical bytes.
- `npm run check`, `npm test`, `npm run build` in `web/`; build both with and
  without a packaged `public/firmware`.
- `.venv/bin/python scripts/sim.py --check-baseline` (sticks3 PNGs unchanged)
  and `--models`; `python -m unittest discover -s scripts/tests`; then one full
  `bash scripts/check.sh`. No firmware env is touched, so no env rebuilds.
- Browser (Playwright): `/three-js-test` for each device at every viewpoint,
  screenshots compared against M5Stack product photos for orientation, screen
  placement and button positions; the home page at desktop and phone widths,
  light and dark; keyboard turning; reduced motion; WebGL disabled shows the
  flat fallback; a subpath `BASE_PATH`; clean console.
- Not claimed: that the previews match real hardware colours or screens. Copy
  says "simulated screen on M5Stack's published model".

Finish with the commit timeline and the push / pull request question.
