# Display Hub

## Working agreements

- Display Hub is a desktop studio that renders widgets and sends the pixels to
  ESP32 displays. Displays are dumb terminals: they show pixels and report
  button presses. Keep it that way. Do not add firmware-side widgets, runtime
  configuration on the display, captive portals, cloud services or accounts
  without a request.
- Keep the default firmware app small and readable. Prefer clear modules over
  extra features.
- Preserve user changes. Do not push commits unless requested. Use a TODO list
  and focused local commits with descriptive titles and bodies. Keep parallel
  workstreams on distinct files and coordinate shared interfaces.
- Pinned versions: pnpm (`packageManager` in the root `package.json`), the
  catalog in `pnpm-workspace.yaml`, and the firmware platform, Arduino-ESP32,
  M5Unified and M5GFX in `firmware/platformio.ini`. Do not bump a pin without
  running every check it touches.

## Repository

| Path | What it is |
|---|---|
| `packages/core` | Models (zod), protocol, frames, data sources, playlist engine |
| `packages/studio` | React studio, and the canvas renderer in `src/render` |
| `packages/simulator` | Virtual displays that speak the protocol, with a demo page |
| `apps/desktop` | Electron app: `apps/desktop/electron/` main process, `apps/desktop/renderer/` UI and frame window, `apps/desktop/cli/` the `dhub` command line |
| `apps/mobile` | Capacitor shell around the studio, Android, sample data |
| `firmware/` | ESP32 firmware (PlatformIO, Arduino). Its own AGENTS rules are below |
| `web/` | Astro installer site and 3D device previews. Separate npm project |
| `docs/` | Protocol, guides, hardware notes. `docs/superpowers` is design history |

## Packages and boundaries

- **`packages/core`**: pure logic. Its `src/` must not import the DOM, Node
  built-ins or Electron. It is shared by the studio, the simulator, the desktop
  app and the mobile app.
- **Seams.** `Platform` (`packages/core/src/ports.ts`) is what the engine needs
  from its host: storage, sockets, discovery, fetching, rendering, time and
  logging. Electron implements it now; Android will. `HubApi`
  (`packages/core/src/api.ts`) is what the UI calls. The studio never reaches
  the engine any other way.
- **Third, optional seam.** `ShellHost` (`packages/studio/src/app/shellHost.ts`) is the
  window around the studio: window buttons, the app menu and appearance storage.
  Desktop implements it in `apps/desktop/renderer/shellHost.ts`. The dev page and
  mobile have none, so they get no window buttons or app menu. The window is
  frameless: the title bar stays outside `HubGate`, shows at every width when
  there is a shell, and anything clickable that can sit over it needs a no-drag
  rule in `packages/studio/src/app/titlebar/titlebar.css`.
- **Colour.** Every studio colour must work in light and dark. Use the tokens in
  `packages/studio/src/styles.css`, never fixed colours, except display bezels.
- **`packages/core/src/engine`** runs devices, pairing, playlists and frame
  output through `Platform`. Engine code must not call a socket, file or
  network API directly.
- **`packages/studio/src/render`** is the only code that draws a `Scene`. Previews
  and device frames both go through it, so a preview is what the display shows.
  Do not draw widgets or pages in components or in `apps/desktop`. The desktop frame
  window calls `renderScene` from `@display-hub/studio/render`.
- **`apps/desktop/electron`** owns the engine host, sockets, mDNS, fetching,
  files, tokens and the tray. **`apps/desktop/renderer`** is the UI and the
  hidden frame window. Electron security settings live in
  `apps/desktop/electron/security.ts`; keep them.
- **`apps/mobile`** is a shell only. Platform code for Android goes behind
  `Platform`, not into the studio.
- **`packages/simulator`** must use the real protocol code from `packages/core`.
  Do not add a simulator-only message or shortcut.
- **Protocol changes** touch these together, in one change: `packages/core/src/protocol/messages.ts`,
  `packages/core/protocol-vectors.json` (shared with the core tests and the
  firmware host test), `docs/protocol.md`, `packages/simulator`, and the firmware
  hub client (`firmware/lib/hub`). A message-shape change is
  made in all of them or none.
- **Widgets and pages.** A playlist page has a layout (`LAYOUTS` in
  `packages/core/src/model/widget.ts`) that splits the picture into cells, each
  holding one saved widget, dark or light. A display shows a playlist or one
  widget, resolved to a `Scene` (`packages/core/src/model/scene.ts`, no ids).
  Widgets adapt to their box; round panels draw inside the inscribed square.
- **Redraws.** A redraw happens when `frameInputs()`, built from the scene's
  parts, settings and data, returns different object references. Library edits
  and data fetches must **replace** objects, never mutate them.
- **A new widget type** touches `widgetSchema` and `defaultWidgetName`
  (`packages/core/src/model/widget.ts`), a drawer in
  `packages/studio/src/render/widgets/` registered in its `index.ts`, its options
  in `packages/studio/src/pages/widgets/options/`,
  `packages/studio/src/components/widgetMeta.ts` and
  `packages/studio/tests/render/cases.ts`. If it shows fetched data, also
  `packages/core/src/data/sources.ts` and `packages/core/src/engine/frameInputs.ts`.

## Sources of truth

| Fact | Lives in | Never also in |
|---|---|---|
| Protocol message shapes and constants (`PROTOCOL_VERSION`, `DEFAULT_PORT`, `SERVICE_TYPE`, `WS_PATH`) | `packages/core/src/protocol/messages.ts` | simulator, firmware constants |
| Protocol test vectors | `packages/core/protocol-vectors.json` | test files as literals |
| Protocol prose | `docs/protocol.md` | code comments that restate the rules |
| Layouts, cell counts, widget types and their options, clock faces (`CLOCK_FACES`) | `packages/core/src/model/widget.ts` | UI copy, renderer literals |
| Library shape and version | `packages/core/src/model/library.ts`; `packages/core/src/model/migrate.ts` is the only place the version 1 shape lives | studio, `apps/desktop` |
| How a widget is drawn | `packages/studio/src/render/widgets/` | components, `apps/desktop` |
| Starter content (the first widgets and playlists a new library gets) | `packages/studio/src/render/starter.ts` | docs |
| Board capabilities: label, chip, buttons, touch, display geometry, pins, SD, battery, driver, `installer` flag | `firmware/boards/boards.yaml` | `firmware/platformio.ini` |
| Build facts: board, partitions, flash, memory type (the X4 partition CSV is `firmware/boards/partitions/xteink_x4.csv`) | `firmware/platformio.ini` | `boards.yaml` |
| Simulator display geometry | `packages/simulator/src/presets.ts`, copied by hand from `boards.yaml` | keep in step; a change to one needs the other |
| Project name, tagline, WiFi hostname, module switches, display brightness, gesture timing | `firmware/config.yaml` | firmware literals, web copy, generated headers (`generated_config.h` is generated, ignored) |
| Version | git tag or `--version`; fallback `git describe --tags --always`, then `0.0.0-dev` | `config.yaml` |
| Bootloader offset | one map in `firmware/scripts/firmware_images.py` (`ESP32` 0x1000, others 0x0) | elsewhere |
| OTA password, dev WiFi credentials, weather_lat / weather_lon | gitignored `firmware/secrets.yaml` | `config.yaml`, tests, fixtures, manifests, `index.json` |
| Site board copy: families, how to recognise a board, observed status, never-packaged boards | `web/src/content/site.ts` | `index.json` |
| Site project copy | `index.json` (generated by the packager from `firmware/config.yaml`), then `web/src/content/site.ts` | duplicated literals |
| Simulated status screens shown in the docs and on the site | `docs/hardware/screens/<id>-status.png`, from `firmware/scripts/sim.py` | `web/` |
| 3D model sources, parts, orientation, preview screen pixels | `web/models/<id>/model.yaml` | `web/src/lib/device3d/devices/<id>.ts`, `boards.yaml` (preview-only devices) |
| 3D device look: materials, views, shadow, canvas scale | `web/src/lib/device3d/devices/<id>.ts` | `model.yaml` |
| Mesh credits and licences | `web/models/<id>/model.yaml`, mirrored in `CREDITS.md` | site copy, `index.json` |
| Hardware status (what was observed, on which unit, when) | `TODO.md` | README wording beyond its summary table |
| Command line on/off and access | `cli.json` in the data folder, `apps/desktop/electron/cli/settings.ts` | the library, the socket |
| Saved WiFi networks | `networks.json` in the data folder, through `apps/desktop/electron/platform/secretStore.ts` | the library, logs, arguments, call results |
| Window actions, labels and shortcuts | `apps/desktop/electron/ipc/windowActions.ts` | the native and in-app menus, which read it |
| The app's light or dark choice | `appearance.json` in the data folder, through `apps/desktop/electron/appearance.ts` | the library, the socket |
| Studio colour tokens (light and dark) | `packages/studio/src/styles.css` | fixed colours in components; the window background in `apps/desktop/electron/appearance.ts` repeats `--background` in both themes, so change them together |
| Agent guide text (`dhub guide`) | `apps/desktop/cli/guide.md` | the skill and Settings copy, which point to it |
| WiFi handover byte format | `firmware/test/wifi-handover-vectors.json`, with `docs/superpowers/specs/2026-12-27-wifi-at-flash-design.md` | code comments |

## Global constraints

- **No secrets** in `firmware/config.yaml`, tests, fixtures, manifests or `index.json`.
  `config.yaml` is embedded in published firmware and text in it is public.
- **Personal data.** Do not commit real WiFi names, coordinates, passwords or
  device tokens. Tests use fixtures with invented values.
- **Tokens.** Device tokens live apart from the library and are encrypted by the OS when
  it can (`apps/desktop/electron/platform/index.ts`). Never log a token. It crosses the
  wire once, at pairing; later links prove knowledge of it with an HMAC.
- **OTA scope (firmware):** compiled in only when `ota.enabled`, `wifi.enabled`
  and an `ota_password` in `secrets.yaml` all hold. CI and release builds have
  no secrets file, so they ship with OTA off.
- **Gating (firmware):** every optional module's `.cpp` is wrapped in
  `#if FEATURE_<X>` (`FEATURE_WIFI`, `FEATURE_OTA`, `FEATURE_DISPLAY`,
  `FEATURE_SD`). Do not rely on `lib_ldf_mode`. `FEATURE_DISPLAY` also needs a
  board with a display; `FEATURE_SD` a board with an `sd` entry.
- **Optional libraries (firmware):** PlatformIO's finder ignores `#if`, so
  `lib/storage` and `lib/epd` are kept out of builds that do not use them by
  `unused_libs()` in `firmware/scripts/config/boards.py`, and `LovyanGFX` by
  `[env] lib_ignore`.
- **Preview-only 3D devices:** a model with no board row (`cardputer`, `papermono`,
  `stackchan`) never gets a `boards.yaml` row, a PlatformIO env, an installer entry or
  an `index.json` entry, and is labelled as a preview wherever it is shown. Check a
  mesh's licence before committing a GLB built from it, and credit it in `CREDITS.md`.
- **X4 never in the installer:** the `x4` row has `installer: false`; the
  packager skips it. Do not remove that without a decision about its stock
  bootloader and partition table.
- **Serial (firmware):** never block waiting for USB serial. Improv Serial
  shares the log port and must tolerate non-Improv bytes.
- **Reflash safety:** the web installer must never write inside the NVS
  partition. Parts stay separate (bootloader, partitions, boot_app0, firmware);
  no merged image; `new_install_prompt_erase: true`.
- **File size:** every source file stays at or under 300 lines (README at or
  under 250). Anything repeated three or more times becomes a shared helper or
  component. Split by responsibility, not by line count alone.
- **Hardware claims:** report hardware behaviour as pending unless it was
  observed, and record the observation in `TODO.md` with a date, the board, the
  build and who saw it. A simulated PNG is not display rendering. Compiling is
  not hardware evidence. Make no battery life claims.
- **Hub on hardware:** the hub client has only had initial testing, on one
  NerdMiner Stick (`TODO.md`). Keep every claim beyond that entry, and every
  other board, pending.
- **Replica faces:** replicas never show a maker's name, logo or badge text, in the art,
  code names or the app. Use a model-style name of our own, in `replicas/<name>/`. Steps
  and the naming rule: `packages/studio/src/render/widgets/clock/replicas/README.md`.

## Firmware

Firmware lives in `firmware/`. Run its commands from that folder.

### Module boundaries

- `scripts/generate_config.py` plus `scripts/config/core.py` and
  `scripts/config/sections/*.py` validate YAML and compile values into
  `generated_config.h`; firmware never parses key names or text. Each section
  exports `KEY`, `REQUIRED`, `DEFAULT`, `INCLUDES`, `validate(value, ctx)`,
  `emit(cfg, ctx)` and optionally `features(cfg, ctx)`. Unknown keys are errors
  reported with the key path. `scripts/platformio_config.py` runs it before each
  build and defines the `BOARD_*` and `FEATURE_*` macros.
- `lib/core`: `Log.h` and `Every.h`. Pure, no hardware.
- `lib/board`: `Board.h` and `BootHold.h`, with one of `BoardM5.cpp`,
  `BoardLgfx.cpp` or `BoardXteink.cpp` chosen by `BOARD_DRIVER_*`. It is the
  only place that touches touch, the status LED, battery, the panel, the power
  latch or the buttons. It hands the display code a `display::Screen`
  (`board::screen()`).
- `scripts/config/board_schema.py` validates board rows strictly;
  `scripts/config/boards.py` turns them into `BOARD_*` macros and `unused_libs`.
- `lib/input/src`: `Gesture.h`, `TouchZones.h`, `TouchPad.h` and `AdcLadder.h`
  are pure, header-only, host-tested; no Arduino or hardware includes.
- `lib/store`: `Settings` wraps NVS (Preferences) and skips unchanged writes.
- `lib/improv`: pure Improv Serial codec, host-tested.
- `lib/net`: WiFi, the Improv Serial handler and ArduinoOTA. Improv is
  non-blocking and advanced by `net::updateImprov()`: 15 s connection timeout,
  credentials saved only after success (through `Settings`, not the driver's
  flash storage), previous credentials restored on failure. `FEATURE_WIFI`, `FEATURE_OTA`.
- `lib/handover`: pure parser of the one-time WiFi handover that the app writes
  with the firmware. Host-tested. `lib/net` imports it: `beginWifi()` saves a valid
  handover to `Settings`, then erases its sector. Format: the Sources of truth table.
- `lib/display` (`Display.h`, `Screen.h`, pure `Layout.h`, `Theme.h`, shared
  `Draw.h`/`Draw.cpp` helpers) and `src/StatusView.{h,cpp}`: render a plain
  model on any panel size; no input logic. Mono screens draw only through
  `draw::` helpers. `FEATURE_DISPLAY`.
- `lib/epd`: the SSD1677 driver, used only by `BoardXteink.cpp`.
- `lib/storage`: microSD (`storage::begin()` after `board::begin()`).
  `FEATURE_SD`.
- `lib/hub` (the display side of the protocol, `HubServer`, `Session`, `Pairing`,
  `Protocol`): enabled by `hub.enabled` and `FEATURE_HUB`, which also needs
  WiFi and a display. It must pass the shared protocol vectors
  (`firmware/test/test_hub_*`) and follow the protocol change rule above.
  `src/HubApp.h` wires it into the app.
- `sim/` and `scripts/sim.py`: host screenshots of the display code through
  `env:sim`; `sim/baseline/` is the 240x135 reference. `--clock` renders the
  desk-clock faces through `env:sim-clock`.
- `src/main.cpp`: wiring only: board, gestures, status view.
- `scripts/package_firmware.py` and `scripts/firmware_images.py`: read build
  outputs, validate images and the NVS-overlap guard, write ESP Web Tools
  manifests and `index.json`.

### examples/desk-clock

Built by envs `nmtv-clock` (board `nmtv`) and `nerdstick-clock` (board
`nerdstick`). It has its own `config.yaml`, `config_schema.py` (`clock` and
`weather` sections), `include/` headers, sources in `src/` and host tests
(`test/test_clock_*`). The `firmware/examples/desk-clock/include/` headers are pure and carry no hardware
includes. Faces only read `Model` and set request flags; they never call the
board, WiFi or the network. Weather coordinates live only in `secrets.yaml`
(`weather_lat`, `weather_lon`), never in `config.yaml`, and a build that has
them must not be published. The example is not packaged; its env names differ
from their board ids.

### Build and validation (firmware)

Create a Python virtual environment in `firmware/` and install
`requirements.txt` into it. Use `.venv/bin/pio run -e <env>` for a firmware
build and `.venv/bin/pio device list` to identify serial devices. On Windows
the same tools are `.venv\Scripts\pio` and `.venv\Scripts\python`. The
PlatformIO Python environment must contain PyYAML for the pre-build generator.

- Logic changes: `.venv/bin/pio test -e native` and
  `.venv/bin/python -m unittest discover -s scripts/tests -v`, or both with
  `bash scripts/check.sh`. Build every env first; the packaging tests use
  PlatformIO's esptool.
- Build every env you could have affected (`python scripts/list_envs.py` lists
  them) and verify a build after integration.
- Display changes: also run `.venv/bin/python scripts/sim.py --check-baseline`
  (the sticks3 PNGs must stay byte-identical); `scripts/check.sh` does this
  locally and drops the byte compare when `CI` is set. For desk-clock faces
  also look at `scripts/sim.py --clock`.
- Windows has no native compiler by default: use WSL or
  `docker run --rm -v "${PWD}:/src" -w /src gcc:14 sh -c "..."`.
- Keep the README, `docs/`, `config.yaml` comments and the validation limits in
  `scripts/config/sections/*.py` aligned. Do not copy a limit into docs without
  checking the code.
- Do not claim a successful compile proves pairing, button identity, display
  rendering, typing reliability, WiFi provisioning, OTA or battery runtime.

### Flashing safety

Before flashing, reidentify the intended USB device and verify its chip and
flash identity. Flash only within the user's authorisation. Port names are
examples, not stable device identifiers. Close serial monitors before uploading.
Never run erase, upload or `espota` against a device the user has not named.
Report physical checks as pending unless observed or confirmed by the user, and
record them in `TODO.md`.

Backups: do not take a backup of a device's firmware unless the user asks. It is
our own code and can be rebuilt. The exception is a board still running its
maker's firmware, which cannot be rebuilt:

XTEINK X4: some units are USB-locked. Before any first flash check the lock
status and take a full 16 MB backup (`esptool read_flash 0x0 0x1000000`), then
flash only the app at `0x10000`. Never use `pio run -e x4 -t upload` (it writes
the bootloader and partition table), never erase flash, never touch NVS.

NM-TV-154 and NerdMiner Stick, while they run the maker's firmware: take the full
backup described in their hardware notes before the first flash; the web
installer erases the stock firmware.

## Desktop command line and board setup

- Boundaries: `apps/desktop/cli` is a client only (commands in `cli/commands/`,
  listed in `cli/table.ts`). `electron/cli` is the socket and settings;
  `electron/setup` is board setup. Only the hidden `renderer/setup` page opens a port.
- Command line settings are never reachable over the socket. Each call's access
  (`read` or `full`) is in `needs` in `electron/cli/calls.ts`.
- A new `HubApi` or `BoardSetup` call declares its access there, gets a command
  module in `cli/table.ts`, checks its arguments and has a test.
- Passwords are typed or piped in, and never appear as arguments, output, logs or
  call results. Text from a device or the network goes through `cli/safe.ts`.
- Validation: desktop `typecheck` and `test`; `pnpm test:e2e` for socket, settings or
  setup changes. Try `dhub` in a separate profile: `docs/cli-runbooks.md`, runbook 11.

## Web (`web/`)

- `web/` is an independent Astro site. It reads everything from the packaged
  `index.json`, `web/src/content/site.ts` and the renders in `docs/hardware/screens/`;
  it does not duplicate `config.yaml`. The picker preselects no board.
- `web/scripts/models` (`npm run models`): STL to GLB from
  `web/models/<id>/model.yaml`; reference in `web/models/README.md`. GLBs are
  committed in `web/public/models/`.
- `web/src/lib/device3d`: the Three.js viewer; one `DeviceLook` per
  `devices/<id>.ts`, registered by file. `web/src/components/Device3D.astro`
  mounts it with a 2D fallback; `web/src/lib/lineup.ts` picks the hero's 3D
  entries. `/three-js-test` is the unlinked, noindex workbench
  (`web/src/pages/three-js-test.astro`, `web/src/components/three-test/`). Guide:
  `docs/hardware/3d-models.md`.
- Web changes: `npm ci`, `npm run check`, `npm test` and `npm run build` in `web/`.
- Model changes: `npm run models <id>` in `web/`, commit the GLB, and look at
  every view on `/three-js-test`. For a preview-only device re-render its screen
  with `firmware/scripts/sim.py --models <id>`. A render is not hardware evidence.

## Monorepo build and validation

From the repository root (pnpm workspace, Node 22.12 or later):

- `pnpm install --frozen-lockfile`, then `pnpm typecheck`, `pnpm test`,
  `pnpm build`. `pnpm check` runs the three in order.
- `pnpm sim` starts the virtual displays; `pnpm dev` starts the desktop app.
- `pnpm test:e2e` runs the Playwright tests in `apps/desktop/e2e` (it builds first).
- Protocol or engine changes: run `pnpm test` in `packages/core` and
  `packages/simulator`; the firmware host tests in `firmware/test/test_hub_*` must pass too.
- Renderer changes: `pnpm test` in `packages/studio`, and look at the preview
  and a simulated display before calling a layout done.

## CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.
<!-- CODEGRAPH_END -->
