# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Display Hub is a desktop studio that renders widgets (clock, date, weather, news, text, images) and
sends the pixels to ESP32 displays on the LAN. Displays are dumb terminals: they show pixels and report
button presses. Keep it that way. Do not add firmware-side widgets, runtime configuration on the
display, captive portals, cloud services or accounts without a request.

`AGENTS.md` holds the same rules for other coding agents. A rule changed in one file changes in both.

## Working agreements

- Preserve user changes. Do not push unless asked. Use a TODO list and focused local commits with
  descriptive titles and bodies. Keep parallel workstreams on distinct files and coordinate shared
  interfaces.
- Every source file stays at or under 300 lines (README 250). Split by responsibility. Anything
  repeated three or more times becomes a shared helper or component.
- Keep the default firmware app small. Prefer clear modules over extra features.
- Versions are pinned in the root `package.json` (`packageManager`), the catalog in
  `pnpm-workspace.yaml`, and `firmware/platformio.ini` (platform, M5Unified, M5GFX). Do not bump a pin
  without running every check it touches.

## Commands

There are three toolchains: the pnpm workspace (`packages/*`, `apps/*`; Node 22.12+), PlatformIO in
`firmware/`, and a separate npm project in `web/`. There is no linter; typecheck and tests are the gate.

### Workspace (repository root)

```sh
pnpm install --frozen-lockfile
pnpm check                  # typecheck, test and build, in order; each also runs alone
pnpm sim                    # virtual displays; prints pairing codes, demo page on 127.0.0.1:7790
pnpm dev                    # the desktop app
pnpm cli <args>             # dhub from the checkout; run `pnpm build` first and after CLI edits
pnpm test:e2e               # Playwright against the built app (builds first)
pnpm --filter @display-hub/studio dev     # the studio alone in a browser, on mock data

# One package, one file, one test
pnpm --filter @display-hub/core test
pnpm --filter @display-hub/core exec vitest run tests/engine/player.test.ts
pnpm --filter @display-hub/core exec vitest run -t "part of the test name"
pnpm --filter @display-hub/desktop exec playwright test e2e/hub.spec.ts     # after pnpm build

# Contact sheets of every widget on every test panel
cd packages/studio && SHEETS=<output folder> ZOOM=2 pnpm exec vitest run tests/render/sheets.test.ts
```

Set `DISPLAY_HUB_DATA_DIR=<folder>` to run the app or `dhub` in a separate profile that leaves the
user's own library alone. `docs/cli-runbooks.md`, runbook 11, has the full recipe with simulated displays.

### Firmware (from `firmware/`)

```sh
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt    # once
python3 scripts/list_envs.py                         # the firmware envs
.venv/bin/pio run -e <env>                           # build one
.venv/bin/pio test -e native                         # host C++ tests
.venv/bin/pio test -e native -f test_gesture         # one suite
.venv/bin/python -m unittest discover -s scripts/tests -v
.venv/bin/python -m unittest discover -s scripts/tests -p test_boards.py     # one file
.venv/bin/python scripts/sim.py --check-baseline     # host screenshots; sticks3 must match byte for byte
bash scripts/check.sh                                # all host checks; build every env first
```

On Windows the tools are in `.venv\Scripts`, and native tests need WSL or a `gcc:14` container.

### Site (from `web/`)

`npm ci`, `npm run check`, `npm test`, `npm run build`, `npm run dev`. One test file:
`npx tsx --test tests/models.test.ts`. `npm run models <id>` rebuilds a GLB.

### What to run for a change

| Change | Run |
|---|---|
| Protocol or engine | `test` in `core` and `simulator`, plus `pio test -e native` (`test_hub_*`) |
| Renderer | `test` in `studio`; also look at contact sheets or the preview, and a simulated display |
| Desktop, `dhub` | desktop `typecheck` and `test`; `pnpm test:e2e` for socket, settings or setup changes |
| Firmware logic | native and Python tests; build every env you could have affected |
| Firmware display code | the above plus `sim.py --check-baseline`; `sim.py --clock` for desk-clock faces |
| 3D model | `npm run models <id>`, commit the GLB, look at every view on `/three-js-test` |

## Architecture

### How a picture reaches a display

1. `Hub` (`packages/core/src/engine/hub.ts`) owns the library, tokens, data sources, discovery and one
   `DeviceRunner` per paired display. It implements `HubApi`.
2. `DeviceRunner` keeps the link alive, moves through the playlist's pages, handles button presses, and
   wakes at the next clock boundary (`redrawMs`: a second or a minute, always a minute on e-ink) or page end.
3. A display shows a playlist page or one widget, resolved to a `Scene` (`core/src/model/scene.ts`: a layout
   and a widget and theme per cell, no ids). A redraw happens when `frameInputs()`, built from the scene's
   parts, settings and data, returns different object references. Library edits and data fetches must
   therefore **replace** objects, never mutate them.
4. `engine/painter.ts` calls `Platform.render`: one render at a time, newest request wins, limited
   resends. This is not the drawing `Painter` in `studio/src/render/painter.ts`.
5. On desktop, `render` goes to a hidden sandboxed window (`electron/renderWindow.ts`,
   `renderer/frame.ts`) that runs `renderScene` from `@display-hub/studio/render` and returns RGBA.
6. `core/src/protocol` encodes RGBA to `rgb565` or `mono1` strips. Only one frame is in flight, until
   the display answers `shown`.
7. In firmware, `lib/hub/HubServer` receives on the httpd task and only queues bytes. `HubApp` handles
   them from the Arduino loop, the only task that touches the protocol, NVS and the panel.

The display is the WebSocket server and the app is the client. `docs/protocol.md` covers discovery,
pairing and authentication.

### Boundaries

- **`packages/core`** is pure logic: no DOM, Node built-ins or Electron in `src/`.
- **Two seams.** `Platform` (`core/src/ports.ts`) is what the engine needs from its host: storage,
  sockets, discovery, fetching, rendering, time, logging. Engine code never calls those APIs directly.
  `HubApi` (`core/src/api.ts`) is what the UI calls; the studio never reaches the engine any other way.
  Desktop answers it over IPC, and the studio dev page and mobile shell use `createMockApi()`.
- **A third, optional seam.** `ShellHost` (`studio/src/app/shellHost.ts`) is the window around the
  studio: window buttons, the app menu and appearance storage. Desktop implements it in
  `renderer/shellHost.ts`. The dev page and mobile have none, so they get no window buttons or app menu.
  The window is frameless: the title bar stays outside `HubGate`, shows at every width when there is a
  shell, and anything clickable that can sit over it needs a no-drag rule in
  `studio/src/app/titlebar/titlebar.css`.
- **Colour.** Every studio colour must work in light and dark. Use the tokens in `studio/src/styles.css`,
  never fixed colours, except display bezels.
- **`packages/studio/src/render`** is the only code that draws a `Scene`, so a preview is what the display
  shows. Do not draw widgets or pages in components or in `apps/desktop`.
- **`apps/desktop/electron`** owns the engine host, sockets, mDNS, files, tokens and the tray.
  `electron/cli` is the `dhub` socket and settings; `electron/setup` is board setup. Only the hidden
  `renderer/setup` page opens a serial port. Keep the settings in `electron/security.ts`.
- **`apps/desktop/cli`** is only a client of the running app's socket.
- **`apps/mobile`** is a shell with sample data. Android platform code goes behind `Platform`.
- **`packages/simulator`** uses the real protocol code. Never add a simulator-only message or shortcut.
- **`web/`** reads the packaged `index.json`, `web/src/content/site.ts` and
  `docs/hardware/screens/`. It does not duplicate `config.yaml`. The board picker preselects nothing.

### Changes that span several places

- **Protocol message:** `core/src/protocol/messages.ts`, `core/protocol-vectors.json`,
  `docs/protocol.md`, `packages/simulator` and `firmware/lib/hub`, all in one change or none.
- **`HubApi` call:** `core/src/api.ts`, `engine/hub.ts`, argument schema in `electron/ipc/methods.ts`,
  access (`read` or `full`) in `needs` in `electron/cli/calls.ts`, the studio's `dev/mockApi.ts`, a
  command module in `cli/commands/` listed in `cli/table.ts`, and a test. A `BoardSetup` call is the
  same, with its schema in `electron/setup/methods.ts`.
- **Widget:** `widgetSchema` and `defaultWidgetName` in `core/src/model/widget.ts`, a drawer in
  `studio/src/render/widgets/` registered in its `index.ts`, its options in
  `studio/src/pages/widgets/options/`, `studio/src/components/widgetMeta.ts`, and
  `studio/tests/render/cases.ts`. If it shows fetched data, also `data/sources.ts` and
  `engine/frameInputs.ts`, or it will not redraw when the data arrives. Widgets adapt to their box; round
  panels draw inside the inscribed square.
- **Clock replica:** follow `packages/studio/src/render/widgets/clock/replicas/README.md`. Replicas never
  show a maker's name, logo or badge text in the art, code names or app. Use a model-style name of our own.
- **Board:** a row in `firmware/boards/boards.yaml` and an env in `platformio.ini`; see `docs/boards.md`.
  Simulator presets (`packages/simulator/src/presets.ts`) copy display geometry by hand, so keep them in step.

### Firmware modules

- `src/main.cpp` is wiring only. `src/HubApp` joins the protocol session to the board; `src/HubView` and
  `src/StatusView` render plain models with no input logic.
- **Configuration is compiled in.** Before each build `scripts/platformio_config.py` runs
  `generate_config.py`, which validates YAML (`scripts/config/core.py`, `sections/*.py`) into
  `generated_config.h` and defines the `BOARD_*` and `FEATURE_*` macros. Firmware never parses config.
  Each section exports `KEY`, `REQUIRED`, `DEFAULT`, `INCLUDES`, `validate(value, ctx)`,
  `emit(cfg, ctx)` and optionally `features(cfg, ctx)`. Unknown keys are errors.
- `lib/board` is the only place that touches touch, LED, battery, panel, power latch or buttons. One of
  `BoardM5.cpp`, `BoardLgfx.cpp` or `BoardXteink.cpp` is chosen by `BOARD_DRIVER_*`. Display code gets a
  `display::Screen` from `board::screen()`. Mono screens draw only through `draw::` helpers.
- `lib/core`, `lib/input`, `lib/improv` and `lib/handover` are pure and host-tested. Logic that needs a host test goes in
  a header with no Arduino includes.
- `lib/net`: WiFi, OTA and Improv. Improv is non-blocking with a 15 s connection timeout. Credentials are
  saved only after a successful join, through `Settings` (`lib/store`, the NVS wrapper), and the previous
  ones are restored on failure. A network installed with the firmware (`lib/handover`) is saved at boot, then wiped.
- **Gating:** wrap every optional module's `.cpp` in `#if FEATURE_<X>`; do not rely on `lib_ldf_mode`.
  `FEATURE_DISPLAY` needs a board with a display, `FEATURE_SD` an `sd` entry, `FEATURE_HUB` WiFi and a
  display. PlatformIO's finder ignores `#if`, so `unused_libs()` in `scripts/config/boards.py` keeps
  `lib/storage` and `lib/epd` out of builds, and `lib_ignore` does it for `LovyanGFX`.
- `examples/desk-clock` is a separate app (envs `nmtv-clock`, `nerdstick-clock`) with its own config and
  schema. Its `include/` headers are pure. Faces only read `Model` and set request flags; they never call
  the board, WiFi or network. It is not packaged.

## Sources of truth

Each fact lives in one place. Do not repeat it elsewhere.

| Fact | Lives in |
|---|---|
| Protocol shapes and constants; test vectors; prose | `core/src/protocol/messages.ts`; `core/protocol-vectors.json`; `docs/protocol.md` |
| Layouts, widget types and options, `CLOCK_FACES` | `core/src/model/widget.ts` |
| Library shape and version | `core/src/model/library.ts`; `core/src/model/migrate.ts` is the only place the version 1 shape lives |
| First widgets and playlists of a new library | `studio/src/render/starter.ts` |
| Board capabilities, pins, display geometry, `installer` flag | `firmware/boards/boards.yaml` |
| Build facts: board, partitions, flash, memory type | `firmware/platformio.ini` |
| Project name, tagline, hostname, module switches, brightness, gesture timing | `firmware/config.yaml` |
| Version | git tag or `--version`, then `git describe`, then `0.0.0-dev` |
| Bootloader offsets | `firmware/scripts/firmware_images.py` |
| OTA password, dev WiFi, `weather_lat`, `weather_lon` | gitignored `firmware/secrets.yaml` |
| Site board copy; site project copy | `web/src/content/site.ts`; `index.json` from the packager, then `site.ts` |
| Status screens in the docs and site | `docs/hardware/screens/<id>-status.png`, made by `firmware/scripts/sim.py` |
| 3D model source, parts, orientation, credits | `web/models/<id>/model.yaml`; credits mirrored in `CREDITS.md` |
| 3D look: materials, views, shadow, scale | `web/src/lib/device3d/devices/<id>.ts` |
| What was observed on real hardware | `TODO.md` |
| Command line on/off and access; saved WiFi networks | `cli.json` and `networks.json` in the app's data folder |
| Window actions, labels and shortcuts | `apps/desktop/electron/ipc/windowActions.ts` (the native menu and the in-app menu read it) |
| The app's light or dark choice | `appearance.json` in the app's data folder, through `apps/desktop/electron/appearance.ts` |
| Studio colour tokens | `packages/studio/src/styles.css`. The window background in `apps/desktop/electron/appearance.ts` repeats `--background` in both themes; change them together |
| Agent guide text (`dhub guide`) | `apps/desktop/cli/guide.md` |
| WiFi handover byte format | `firmware/test/wifi-handover-vectors.json` and its design doc in `docs/superpowers/specs/` |

Keep the README, `docs/`, `config.yaml` comments and the limits in `scripts/config/sections/*.py`
aligned. Check the code before copying a limit into docs.

## Constraints

### Secrets and untrusted text

- `config.yaml` is embedded in published firmware, so its text is public. No secrets there or in tests,
  fixtures, manifests or `index.json`. No real WiFi names, coordinates or tokens; invent fixture values.
- Device tokens are stored apart from the library, encrypted by the OS when it can. Never log one. A token
  crosses the wire once, at pairing; later links prove knowledge of it with an HMAC.
- Passwords are typed or piped in. They never appear in arguments, output, logs or call results.
- Text from a device or the network goes through `apps/desktop/cli/safe.ts` before `dhub` prints it.
- Command line settings are never reachable over the socket.
- OTA is compiled in only when `ota.enabled`, `wifi.enabled` and an `ota_password` all hold. CI and
  releases have no secrets file, so they ship with OTA off. Never publish a build with weather coordinates.

### Hardware claims

Report hardware behaviour as pending unless you or the user observed it. Record observations in `TODO.md`
with the date, board, build and observer. A compile, a passing test or a simulated PNG is not evidence of
rendering, pairing, buttons, WiFi, OTA or battery life. Make no battery life claims. Check `TODO.md` for
what has been seen; anything beyond its entries, on any board, is pending.

### Flashing safety

- Never erase, upload to or run `espota` against a device the user has not named. Before flashing, identify
  the USB device again (`pio device list`) and verify its chip and flash. Port names are not stable
  identifiers. Close serial monitors first.
- **Backups:** do not back up a device's firmware unless the user asks. It is our own code and can be rebuilt.
  The exception is a board still running its maker's firmware, which cannot be; the two rules below are about those.
- **XTEINK X4:** never run `pio run -e x4 -t upload` (it writes the bootloader and partition table), never
  erase flash, never touch NVS. Check the USB lock and take a full 16 MB backup
  (`esptool read_flash 0x0 0x1000000`), then flash only the app at `0x10000`. Its row keeps
  `installer: false`; do not change that without a decision.
- **NM-TV-154 and NerdMiner Stick**, while they run the maker's firmware: take the full backup in
  `docs/hardware/` before the first flash. The
  web installer erases the stock firmware.
- The web installer never writes inside the NVS partition. Parts stay separate (bootloader, partitions,
  boot_app0, firmware), with no merged image and `new_install_prompt_erase: true`.
- Firmware never blocks waiting for USB serial. Improv shares the log port and must tolerate other bytes.

### 3D previews

Models with no board row (`cardputer`, `papermono`, `stackchan`) are preview-only. They never get a
`boards.yaml` row, an env, an installer entry or an `index.json` entry, and are labelled as previews.
Re-render their screens with `firmware/scripts/sim.py --models <id>`. Check a mesh's licence before
committing a GLB, and credit it in `CREDITS.md`. Guide: `docs/hardware/3d-models.md`.
