# Testing

Run the host checks before every commit that touches logic, then build the
boards you changed. Passing tests and compiles do not prove Bluetooth pairing,
button identity, display rendering, typing reliability, WiFi provisioning, OTA
or battery runtime; those are physical checks tracked in [../TODO.md](../TODO.md).

## Commands

| Check | Command | Needs |
|---|---|---|
| Native C++ tests | `.venv/bin/pio test -e native` | tools only |
| Python tests | `.venv/bin/python -m unittest discover -s scripts/tests -v` | a firmware build of every env first |
| Screenshots | `.venv/bin/python scripts/sim.py [--check-baseline] [board-id ...]` | tools only |
| Desk clock screenshots | `.venv/bin/python scripts/sim.py --clock [board-id ...]` ([details](../sim/README.md#desk-clock-faces---clock)) | tools only |
| All host checks | `bash scripts/check.sh` | a firmware build of every env first |
| Firmware build | `.venv/bin/pio run -e <env>` | tools only |
| List envs | `python scripts/list_envs.py` | nothing |
| Site | `cd web && npm ci && npm run check && npm test && npm run build` | Node 22.12 or newer |

`scripts/check.sh` uses `.venv/bin` tools when a virtualenv exists and falls back
to tools on `PATH` (as in CI). The packaging tests read each env's build output
and PlatformIO's esptool, so build every env first:

```sh
for e in $(python3 scripts/list_envs.py | python3 -c "import json,sys;print(' '.join(json.load(sys.stdin)))"); do .venv/bin/pio run -e "$e"; done
```

## Native tests (`test/`)

`[env:native]` builds with the host compiler, `-Itest/stubs` and
`-DFEATURE_BLE_HID=1`, and ignores `board`, `net`, `display`, `store`, `epd` and `storage`. Only
pure logic and the BLE state machine (against stubs in `test/stubs/`) run there.
`test_boot_hold` includes the header-only `lib/board/src/BootHold.h` directly
and supplies a scripted `board::` and the fake clock.

| Suite | Covers |
|---|---|
| `test_gesture` | `Gesture`: debounce, double window, one-shot long press, release suppression, `cancel`, `reset` |
| `test_every` | `Every`: first call, period, millis wraparound, no burst |
| `test_improv` | Improv codec: round trips, garbage then a frame, bad checksum resync, truncated length, WiFi settings, RPC results (with and without strings) |
| `test_boot_hold` | `holdAllButtonsAtBoot` against a scripted board: grace window, hold through reset, early release, no buttons |
| `test_layout` | `makeLayout`: scale steps, the inscribed square on round panels, portrait and legacy 240x135 panels |
| `test_touch_zones` | `touchZone`: strip edges, zero zones, bad width, out-of-range x |
| `test_adc_ladder` | `decodeLadder`: idle level, band edges, the last button, bad input |
| `test_ble` | `BleKeyboard` stroke pacing, explicit release, abort, generation changes, against NimBLE stubs |
| `test_macro_controller_gestures`, `test_macro_controller_picker`, `test_macro_player` | Macro example logic; added with [examples/macro-clicker](../examples/macro-clicker/README.md) |

Add a suite as `test/test_<name>/test_main.cpp` with Unity. Files that include
Arduino or hardware headers cannot run here; put the logic in a header with no
Arduino includes and test that.

## Python tests (`scripts/tests/`)

| File | Covers |
|---|---|
| `test_config_core.py` | YAML loader (duplicate keys), `fields`, `integer`, `cstr`, secrets loading (errors never quote the file), section loading |
| `test_sections.py` | Each built-in section: limits, defaults, errors with paths, feature flags, OTA gating |
| `test_buttons.py` | Button and key-combo parsing, per-board slot counts and the dropped-button warning |
| `test_packaging.py` | Manifest shape, offsets, NVS-overlap guard, checksums, atomic publish, image validation (fixture in `packaging_support.py`) |
| `test_packaging_secrets.py` | Refusal to package builds with `secrets.yaml` values or OTA, `allow_secrets`, no secret in any packaged `.bin` or `.json` |
| `test_boards.py` | Board table schema (unknown keys, driver requirements, touch zones), `BOARD_*` macros per board, `unused_libs`, touch-zone button counts |
| `test_platformio_envs.py` | `platformio.ini` envs against the board table and `scripts/list_envs.py` |
| `test_macro_schema.py` | The macro example's `profiles` section; added with the example |
| `test_sim_models.py` | `sim.py --models`: screen size and flag validation, discovery (boards and models without `screen` skipped, unknown ids reported); needs no compiler |

## Screenshot simulator

`scripts/sim.py` builds `env:sim` once per board that has a display and runs
it on the host. The program compiles the unmodified `lib/display` and
`src/StatusView.cpp` against M5GFX's software renderer and writes PNGs of the
status, splash, hold and fatal screens to `.pio/sim/<board>-<screen>.png`. It
fails unless every PNG has the board's size. There is no window, no account and
no device. It shows layout only, not panel colours, brightness, refresh or
touch. Details: [../sim/README.md](../sim/README.md); later options (an SDL
window, QEMU, Wokwi) are researched in
[hardware/simulation.md](hardware/simulation.md) and not built.

`--check-baseline` also requires the `sticks3` PNGs to equal `sim/baseline/`
byte for byte, so the 240x135 screens cannot change by accident. Run it after
any change under `lib/display` or `src/StatusView.cpp`. Byte-identical PNGs
across compilers and operating systems are unproven, so `scripts/check.sh`
passes `--check-baseline` locally but runs `sim.py` without it when the `CI`
environment variable is set; CI still checks that every board renders at the
right size. `sim.py` finds `pio` beside its own Python or on `PATH`.

## Site tests (`web/`)

| Script | Does |
|---|---|
| `npm run check` | `astro check`, type and template check |
| `npm test` | `tsx --test tests/*.test.ts`: index validation, board facts and grouping, the build guard `check-firmware.ts`, paths and hashes |
| `npm run build` | Verifies a packaged `public/firmware/` if present, then `astro build` |
| `npm run models [id ...]` | Rebuilds `public/models/<id>.glb` from `models/<id>/model.yaml` (not part of `npm test`) |

### 3D model tests

`npm test` includes these; none opens a browser or WebGL.

| File | Covers |
|---|---|
| `tests/models.test.ts` | STL parsing, components, `keep` and `pick`, orientation, `model.yaml` validation with key paths, sources, discs and rects, screen, simplify and `maxKiB` checks, `parseMesh` |
| `tests/models-build.test.ts` | A build from local fixtures: sha256 check, offsets, simplify, `maxKiB`, determinism, meshopt compression |
| `tests/devices.test.ts` | Each `models/<id>/model.yaml`, `public/models/<id>.glb` and `devices/<id>.ts` agree: ids, GLB path, screen pixels, `round`, `mono`, a material for every slot, glass slots exist |
| `tests/lineup.test.ts` | `splitLineup`: 3D entries go live, at most two, `flat` opt-out, missing render dropped |

Manual browser check, after any model, look or viewer change: run `npm run dev`
in `web/`, open `/three-js-test` (`?device=<id>&view=<name>` links a state), and for each device check the five views, that
the screen is upright and not mirrored, the materials, the idle sway and that
dragging turns it. Then load the home page and check the hero, with JavaScript
off or WebGL blocked too: the flat screens must show. Report this as observed
only if you did it; a passing test is not a rendering check.

## CI

`.github/workflows/ci.yml` runs on pull requests and pushes to `main`:

| Job | Does |
|---|---|
| `envs` | `scripts/list_envs.py` lists every `[env:*]` except `native` |
| `build` | Matrix: `pio run -e <env>` per env, no `secrets.yaml`, so OTA is off |
| `test` | Builds every env, runs `scripts/check.sh` (native tests, Python tests, screenshots), then a packaging dry run into a temp directory |
| `web` | `npm ci`, `check`, `test`, `build` in `web/` |

Tooling comes from the composite action `.github/actions/setup` (Python 3.12,
`requirements.txt`, a cache of `~/.platformio`, and optionally Node 22). The
release workflow reuses it; see [flashing-and-ota.md](flashing-and-ota.md).

## Before you claim something works

- State what ran: the command, the env and the result.
- A successful compile is the only claim for `esp32c3`, `esp32`, `stopwatch`,
  `cyd`, `cyd2usb`, `cydusbc`, `jc2432w328` and `x4` until someone runs them on
  hardware. A simulated PNG is not display rendering.
- Report physical checks as pending unless you or the user observed them.
- Do not quote battery life; none has been measured.
