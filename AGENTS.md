# ESP32 Starter Template

## Working agreements

- This is a template: keep the default app small and readable, prefer clear
  modules over extra features, and do not add network services, runtime
  configuration systems or captive portals without a request. The only runtime
  configuration is WiFi credentials provisioned over Improv Serial.
- Targets are the envs in `platformio.ini`: `sticks3`, `stopwatch`, `esp32s3`,
  `esp32c3`, `esp32`, `cyd`, `cyd2usb`, `cydusbc`, `jc2432w328`, `x4`,
  `nerdstick`, `nmtv`, `sticks3-macro`, `nmtv-clock`, `nerdstick-clock`, plus the
  host envs `native`, `sim` and `sim-clock`, on the pinned
  pioarduino platform (Arduino-ESP32 3.3.x), NimBLE, M5Unified and M5GFX. Do not bump pins without
  a build of every env.
- Preserve user changes. Do not push commits unless requested. Use a TODO list
  and focused local commits with descriptive titles and bodies. Keep parallel
  workstreams on distinct files and coordinate shared interfaces.

## Sources of truth

| Fact | Lives in | Never also in |
|---|---|---|
| Project name, BLE name, module switches, gestures, buttons | `config.yaml` | firmware, web copy, generated headers (`generated_config.h` is generated, ignored) |
| Version | git tag or `--version`; fallback `git describe --tags --always`, then `0.0.0-dev` | `config.yaml` |
| Build facts: board, partitions, flash, memory type (the X4 partition CSV is `boards/partitions/xteink_x4.csv`, named in `platformio.ini`) | `platformio.ini` | `boards/boards.yaml` |
| Board capabilities: label, chip, buttons or pins, touch zones, touch_pads, LED, display geometry, panel and touch pins, SD pins, battery, driver, installer flag | `boards/boards.yaml` | `platformio.ini` |
| Bootloader offset | one map in `scripts/firmware_images.py` (`ESP32` 0x1000, others 0x0) | elsewhere |
| OTA password, dev WiFi credentials, weather_lat / weather_lon | gitignored `secrets.yaml` | `config.yaml`, tests, fixtures, manifests, `index.json` |
| Site board copy: families, how to recognise a board, observed status, never-packaged boards | `web/src/content/site.ts` | `index.json` |
| Simulated status screens shown in the docs and on the site | `docs/hardware/screens/<id>-status.png`, from `scripts/sim.py` | `web/` |
| Site project copy | `firmware/index.json` (from `config.yaml`), then `web/src/content/site.ts` | duplicated literals |
| 3D model sources, parts, orientation, preview screen pixels | `web/models/<id>/model.yaml` | `web/src/lib/device3d/devices/<id>.ts`, `boards/boards.yaml` (preview-only devices) |
| 3D device look: materials, views, shadow, canvas scale | `web/src/lib/device3d/devices/<id>.ts` | `model.yaml` |
| Mesh credits and licences | `web/models/<id>/model.yaml`, mirrored in `CREDITS.md` | site copy, `index.json` |

## Global constraints

- **No secrets** in `config.yaml`, tests, fixtures, manifests or `index.json`.
  `config.yaml` is embedded in published firmware and text in it is public.
- **OTA scope:** compiled in only when `ota.enabled`, `wifi.enabled` and an
  `ota_password` in `secrets.yaml` all hold. CI and release builds have no
  secrets file, so they ship with OTA off.
- **Gating:** every optional module's `.cpp` is wrapped in `#if FEATURE_<X>`
  (`FEATURE_BLE_HID`, `FEATURE_WIFI`, `FEATURE_OTA`, `FEATURE_DISPLAY`,
  `FEATURE_SD`). Do not rely on `lib_ldf_mode`. `FEATURE_DISPLAY` also needs a
  board with a display, `FEATURE_SD` a board with an `sd` entry.
- **Optional libraries:** PlatformIO's finder ignores `#if`, so `lib/storage`
  and `lib/epd` are kept out of builds that do not use them by `unused_libs()`
  in `scripts/config/boards.py`, and `LovyanGFX` by `[env] lib_ignore`.
- **Preview-only 3D devices:** a model with no board row (`cardputer`,
  `papermono`, `stackchan`) never gets a `boards/boards.yaml` row, a PlatformIO env, an
  installer entry or an `index.json` entry, and is labelled as a preview wherever
  it is shown. Check a mesh's licence before committing a GLB built from it, and
  credit it in `CREDITS.md`.
- **X4 never in the installer:** the `x4` row has `installer: false`; the
  packager skips it. Do not remove that without a decision about its stock
  bootloader and partition table.
- **Serial:** never block waiting for USB serial. Improv Serial shares the log
  port and must tolerate non-Improv bytes.
- **Reflash safety:** the web installer must never write inside the NVS
  partition. Parts stay separate (bootloader, partitions, boot_app0, firmware);
  no merged image; `new_install_prompt_erase: true`.
- **File size:** every source file stays at or under 300 lines (README at or
  under 250). Anything repeated three or more times becomes a shared helper or
  component.
- **HID descriptor:** unchanged. Changing it requires telling users to forget
  the device and re-pair.
- **Keep Bluetooth awake.** Do not add automatic sleep without considering
  missed input and reconnect delay.
- **Hardware claims:** report hardware behavior as pending unless observed.
  Compile success is the only claim for `esp32c3`, `esp32`, `stopwatch`,
  `cyd`, `cyd2usb`, `cydusbc`, `jc2432w328` and `x4`. On `nerdstick` the screen,
  buttons, BLE pairing, bond reset and WiFi were observed on one unit (2026-12-23);
  typing, Improv and OTA there stay pending; with `nerdstick-clock` the
  screens, buttons, WiFi, NTP and weather were observed (2026-12-23). On `nmtv` and `nmtv-clock` the screen, touch pad,
  WiFi, NTP and weather were observed on one unit (2026-12-21); BLE, Improv
  and OTA there stay pending. A simulated PNG is not
  display rendering. Make no battery
  life claims.

## Module boundaries

- `examples/macro-clicker/include/Macro.h` (`Stroke`, `Macro`, `Profile`) and the
  other `examples/macro-clicker/` sources belong to the example only; the
  default app does not include them.
- `scripts/generate_config.py` plus `scripts/config/core.py` and
  `scripts/config/sections/*.py` validate YAML and compile combos and labels into
  `generated_config.h`; firmware never parses key names or text. Each section
  exports `KEY`, `REQUIRED`, `DEFAULT`, `INCLUDES`, `validate(value, ctx)`,
  `emit(cfg, ctx)` and optionally `features(cfg, ctx)`. Unknown keys are errors
  reported with the key path. `scripts/platformio_config.py` runs it before each
  build and defines the `BOARD_*` and `FEATURE_*` macros.
- `lib/core`: `Log.h` and `Every.h`. Pure, no hardware.
- `lib/board`: `Board.h` and `BootHold.h`, with one of `BoardM5.cpp`,
  `BoardGpio.cpp`, `BoardLgfx.cpp` or `BoardXteink.cpp` chosen by
  `BOARD_DRIVER_*`. The only place that touches button pins, touch, the status
  LED, battery, the panel or the power latch. It hands the display code a
  `display::Screen` (`board::screen()`).
- `scripts/config/board_schema.py` validates board rows strictly;
  `scripts/config/boards.py` turns them into `BOARD_*` macros and `unused_libs`.
- `lib/input/src`: `Gesture.h`, `TouchZones.h` and `AdcLadder.h` are pure,
  header-only, host-tested; no Arduino or hardware includes.
- `lib/store`: `Settings` wraps NVS (Preferences) and skips unchanged writes.
- `lib/ble_hid`: HID transport only, one keystroke at a time, paced by
  `keystroke_ms`; no queue, no macro logic. `FEATURE_BLE_HID`.
- `lib/improv`: pure Improv Serial codec, host-tested.
- `lib/net`: WiFi, Improv Serial handler and ArduinoOTA. Improv is non-blocking
  and advanced by `net::updateImprov()`: 15 s connection timeout, credentials
  persisted only after success, previous credentials restored on failure.
  `FEATURE_WIFI`, `FEATURE_OTA`.
- `lib/display` (`Display.h`, `Screen.h`, pure `Layout.h`, `Theme.h`, shared
  `Draw.h`/`Draw.cpp` helpers) and `src/StatusView.{h,cpp}`: render a plain
  model on any panel size; no input logic. Mono screens draw only through
  `draw::` helpers. `FEATURE_DISPLAY`.
- `lib/epd`: the SSD1677 driver, used only by `BoardXteink.cpp`.
- `lib/storage`: microSD (`storage::begin()` after `board::begin()`).
  `FEATURE_SD`.
- `sim/` and `scripts/sim.py`: host screenshots of the display code through
  `env:sim`; `sim/baseline/` is the 240x135 reference. `--clock` renders the
  desk-clock faces through `env:sim-clock`.
- `src/main.cpp`: wiring only: board -> gestures -> keyboard -> status view.
- `scripts/package_firmware.py` and `scripts/firmware_images.py`: read build
  outputs, validate images and the NVS-overlap guard, write ESP Web Tools
  manifests and `index.json`.
- `web/scripts/models` (`npm run models`): STL to GLB from `web/models/<id>/model.yaml`;
  reference in `web/models/README.md`. GLBs are committed in `web/public/models/`.
- `web/src/lib/device3d`: the Three.js viewer; one `DeviceLook` per
  `devices/<id>.ts`, registered by file. `web/src/components/Device3D.astro`
  mounts it with a 2D fallback; `web/src/lib/lineup.ts` picks the hero's 3D
  entries. `/three-js-test` is the unlinked, noindex workbench
  (`pages/three-js-test.astro`, `components/three-test/`). Guide:
  `docs/hardware/3d-models.md`.
- `web/` is the independent Astro site. It reads everything from the packaged
  `index.json`, `src/content/site.ts` and the renders in
  `docs/hardware/screens/`; it does not duplicate `config.yaml`. The picker
  preselects no board.

## examples/desk-clock

Built by envs `nmtv-clock` (board `nmtv`) and `nerdstick-clock` (board
`nerdstick`); it has its own `config.yaml`,
`config_schema.py` (`clock` and `weather` sections), `include/` headers, sources
in `src/` and host tests (`test/test_clock_*`). The `include/` headers are pure
and carry no hardware includes. Faces only read `Model` and set request flags;
they never call the board, WiFi or the network. Weather coordinates live only
in `secrets.yaml` (`weather_lat`, `weather_lon`), never in `config.yaml`, and a
build that has them must not be published. The example is not packaged; its
env names differ from their board ids, like `sticks3-macro`.

## examples/macro-clicker

Built by env `sticks3-macro`; it has its own `config.yaml`, `config_schema.py`
(`profiles` section), sources and native tests (`test_macro_*`,
`scripts/tests/test_macro_schema.py`). Profiles stay compile-time; the only
runtime state is the remembered active profile index. When changing it,
preserve: one-shot long presses, release suppression after a long press,
explicit HID key release, discarding input during disconnection, aborting
playback on any new press, the A+B chord (which cancels pending gestures so
releases fire nothing), and never replaying or resuming a macro after a
disconnect or abort. The picker must keep working while disconnected; macros
play only when the link is ready. Never put secrets in macro text: it is typed
in clear and embedded in the manifest.

## Build and validation

Create a Python virtual environment and install `requirements.txt` into it.
Use `.venv/bin/pio run -e <env>` for a firmware build and
`.venv/bin/pio device list` to identify serial devices. On Windows the same
tools are `.venv\Scripts\pio` and `.venv\Scripts\python`. The PlatformIO Python
environment must contain PyYAML for the pre-build generator.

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
- Web changes: `npm ci`, `npm run check`, `npm test` and `npm run build` in `web/`.
- Model changes: `npm run models <id>` in `web/`, commit the GLB, and look at
  every view on `/three-js-test`. For a preview-only device re-render its screen
  with `scripts/sim.py --models <id>`. A render is not hardware evidence.
- Windows has no native compiler by default: use WSL or
  `docker run --rm -v "${PWD}:/src" -w /src gcc:14 sh -c "..."`.
- Keep the README, `docs/`, `config.yaml` comments and the validation limits in
  `scripts/config/sections/*.py` aligned. Do not copy a limit into docs without
  checking the code.
- Do not claim a successful compile proves Bluetooth pairing, button identity,
  display rendering, typing reliability, WiFi provisioning, OTA or battery
  runtime.

## Flashing safety

Before flashing, reidentify the intended USB device and verify its chip and
flash identity. Flash only within the user's authorization. Port names are
examples, not stable device identifiers. Close serial monitors before uploading.
Never run erase, upload or `espota` against a device the user has not named.
Report physical checks as pending unless observed or confirmed by the user, and
record them in `TODO.md`.

XTEINK X4: some units are USB-locked. Before any first flash check the lock
status and take a full 16 MB backup (`esptool read_flash 0x0 0x1000000`), then
flash only the app at `0x10000`. Never use `pio run -e x4 -t upload` (it writes
the bootloader and partition table), never erase flash, never touch NVS.

## CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.
<!-- CODEGRAPH_END -->
