# Testing

Run the host checks before a commit that touches logic, then build the envs you
changed. A passing test or a compile does not prove pairing, display rendering,
typing, WiFi provisioning, OTA or battery runtime. Those are physical checks,
tracked in [../TODO.md](../TODO.md).

Commands run from the repository root. The firmware tools live in
`firmware/.venv`, created from `firmware/requirements.txt`.

## Commands

| Check | Command | Needs |
|---|---|---|
| Native C++ tests | `firmware/.venv/bin/pio test -d firmware -e native` | tools only |
| Python tests | `firmware/.venv/bin/python -m unittest discover -s firmware/scripts/tests -v` | tools only |
| Screenshots | `firmware/.venv/bin/python firmware/scripts/sim.py [--check-baseline] [board-id ...]` | tools only |
| Desk clock screenshots | `firmware/.venv/bin/python firmware/scripts/sim.py --clock [board-id ...]` | tools only |
| All firmware host checks | `bash firmware/scripts/check.sh` | a build of every env first |
| Firmware build | `firmware/.venv/bin/pio run -d firmware -e <env>` | tools only |
| List envs | `python3 firmware/scripts/list_envs.py` | nothing |
| Desktop and packages | `pnpm typecheck`, `pnpm test`, `pnpm build` | `pnpm install` |
| Desktop unit tests, including `dhub` | `pnpm --filter @display-hub/desktop test` | `pnpm install` |
| Desktop end-to-end tests | `pnpm test:e2e` (builds the app first) | `pnpm install`, Playwright browsers |
| Everything TypeScript at the root | `pnpm check` (typecheck, test, build) | `pnpm install` |
| Firmware checks through pnpm | `pnpm firmware:check` (runs `firmware/scripts/check.sh`) | a build of every env first |
| Site | `cd web && npm ci && npm run check && npm test && npm run build` | Node 22.12 or newer |

`firmware/scripts/check.sh` uses `firmware/.venv/bin` tools when that virtualenv exists, and falls
back to tools on `PATH`, as in CI.

The root `pnpm test` runs each workspace package's test script. The workspace is
`packages/*` and `apps/*`, which includes `apps/desktop`. `web/` is outside the
workspace and has its own npm lockfile. The root `package.json` is the place to
check which scripts exist.

The packaging tests read each env's build output and PlatformIO's esptool, so
build every env before `firmware/scripts/check.sh`:

```sh
for e in $(python3 firmware/scripts/list_envs.py | python3 -c "import json,sys;print(' '.join(json.load(sys.stdin)))"); do
  firmware/.venv/bin/pio run -d firmware -e "$e"
done
```

## Native tests (`firmware/test/`)

`[env:native]` in `firmware/platformio.ini` builds with the host compiler and
`firmware/test/stubs` on the include path. It ignores `board`, `net`, `display`, `store`, `epd` and
`storage`, so only pure logic runs there. The env also defines `FEATURE_HUB=1`, `HUB_VECTORS` (`packages/core/protocol-vectors.json`) and `HANDOVER_VECTORS` (`firmware/test/wifi-handover-vectors.json`), the cases shared with the app's tests. Each suite is one folder with a
`test_main.cpp` that uses Unity.

| Suite | Covers |
|---|---|
| `test_gesture` | `Gesture`: debounce, double-click window, hold, `cancel`, `reset`, assignments |
| `test_every` | `Every`: first call, period, no burst, millis wraparound |
| `test_improv` | Improv codec: round trips, garbage then a frame, bad checksum, truncated frames, WiFi settings, RPC results |
| `test_wifi_handover` | WiFi handover parser: the cases in `firmware/test/wifi-handover-vectors.json`, sector padding, truncated records |
| `test_boot_hold` | `holdAllButtonsAtBoot`: grace window, hold through reset, early release, boards with no buttons |
| `test_layout` | `makeLayout`: scale steps, inscribed square on round panels, portrait panels |
| `test_touch_zones` | `touchZone`: strip edges, zero zones, bad width, out-of-range x |
| `test_touch_pad` | `TouchPad`: calibration, press and release hysteresis, drift, bad readings |
| `test_adc_ladder` | `decodeLadder`: idle level, band edges, the last button, bad input |
| `test_clock_controls`, `test_clock_math`, `test_clock_pager`, `test_clock_weather`, `test_clock_words` | Desk clock example logic, from its pure headers in `firmware/examples/desk-clock/include/` |

Add a suite as `firmware/test/test_<name>/test_main.cpp`. A file that includes
Arduino or hardware headers cannot run here. Move the logic into a header with
no Arduino includes, and test that.

## Python tests (`firmware/scripts/tests/`)

| File | Covers |
|---|---|
| `test_config_core.py` | YAML loader (duplicate keys, malformed files, non-UTF-8), `fields`, `integer`, `cstr`, secrets loading (errors never echo values), the `schema:` hook |
| `test_sections.py` | Each built-in section: defaults, bounds, feature flags, OTA gating, development WiFi from `firmware/secrets.yaml` |
| `test_boards.py` | Board row schema (unknown keys, driver requirements, touch pads, panel bus, parallel bus, backlight and window limits), `BOARD_*` macros, `unused_libs` |
| `test_platformio_envs.py` | `default_envs` in `firmware/platformio.ini` matches `firmware/scripts/list_envs.py`; aliases and host envs are excluded |
| `test_packaging.py` | Manifest and index shape, offsets from the partition table, NVS-overlap guard, atomic publish, image validation, `installer: false` boards left out |
| `test_packaging_secrets.py` | Refusal to package builds with `firmware/secrets.yaml` values or OTA, `--allow-secrets`, no secret in any packaged file |
| `test_desk_clock_schema.py` | The desk clock example's schema, including the weather secrets |
| `test_sim_models.py` | `firmware/scripts/sim.py --models`: screen validation and discovery; needs no compiler |

The packaging tests need PlatformIO's esptool, so run them after a build.

## Desktop app, `dhub` and board setup (`apps/desktop`)

Vitest runs `apps/desktop/tests/**/*.test.ts`. The `dhub` tests run the real
commands in-process against a stand-in for the app (`tests/cliRig.ts`,
`tests/cliFakeSetup.ts`), so they need no window and no board.

| File | Covers |
|---|---|
| `cliCommands.test.ts` | Overview, exit codes, read-only refusals, names, `--yes`, displays, previews, `open`, `watch`, `schema` and `guide` without the app |
| `cliEditing.test.ts` | Making and changing widgets, saving whole widgets, playlists by page and cell, settings and shared place names |
| `cliBoards.test.ts` | `firmware` and `wifi` commands: checks before a write, `--yes`, backups, progress output, the hidden prompt, saved networks and cancel |
| `cliDocs.test.ts` | Every `dhub` command in the guide, `cli.md` and the runbooks exists, with its options and arguments |
| `cliHostile.test.ts` | Names from the network printed as visible text, never as terminal codes or extra lines; addresses typed by the person are not replaced |
| `cliServer.test.ts` | The socket: private to the user, replaces a stale socket, checks every call's arguments, refuses unknown calls, read-only, streaming, and that CLI settings are off until turned on |
| `cliSetup.test.ts` | `dhub setup`: links and skill written, then removed; leaves files that are not ours |
| `setup.test.ts` | Bundled firmware (damaged files, files outside the folder, overlap with saved settings, where a WiFi network goes) and the board setup service (one board at a time, WiFi written with an install, networks remembered, passwords never returned) |
| `flasher.test.ts` | The flasher's order of checks, backups, erase and restart |
| `handover.test.ts` | The WiFi network's bytes, against `firmware/test/wifi-handover-vectors.json` |

Playwright runs `apps/desktop/e2e/*.spec.ts` against the built app. `e2e/app.ts`
starts it with a temporary `DISPLAY_HUB_DATA_DIR`. `e2e/fakeBoard.ts` stands in
for the app's board setup, so no test reaches a real port, board or keyring.

| Spec | Covers |
|---|---|
| `window.spec.ts` | The page has no Node and no navigation, close hides to the tray, quit asks once when a widget is unsaved |
| `titlebar.spec.ts` | The in-app title bar: minimize, maximize, restore and close, also over an open dialog; Paste goes back to the field in use; Quit asks about unsaved changes; the chosen theme survives a restart, and a damaged appearance file falls back to dark; the bar stays at high zoom; every page in both themes |
| `hub.spec.ts` | Three simulated displays pair, play their playlists, follow buttons and reconnect |
| `cli-settings.spec.ts` | Turning the command line on, limiting it, turning it off, and remembering the choice |
| `dhub.spec.ts` | The built `dhub` pairs a simulated display, builds a page of widgets, plays it, and the studio shows the change |
| `board-setup.spec.ts` | Install with a WiFi network that joins, does not join, or is left out; a write that asks first; a job started elsewhere shown as busy; no firmware; saved networks |

The e2e tests check the software path only. A fake board is not a board: none of
this shows that a real device flashes, backs up or joins WiFi. Those are in
[../TODO.md](../TODO.md).

## Screenshot simulator

`firmware/scripts/sim.py` builds `env:sim` once per board that has a display, and
runs it on the host. The program compiles the unmodified `firmware/lib/display`
and `firmware/src/HubView.cpp` against M5GFX's software renderer. It writes
PNGs of the screens listed in `SCREENS` in `firmware/scripts/sim.py` to
`firmware/.pio/sim/<board>-<screen>.png`. It fails unless every PNG has the
board's size. There is no window and no device. The PNGs show layout only, not
panel colours, brightness, refresh or touch. Details are in
[../firmware/sim/README.md](../firmware/sim/README.md).

`--check-baseline` also requires the `sticks3` PNGs to match
`firmware/sim/baseline/` byte for byte, so the 240x135 screens cannot change by
accident. Run it after any change under `firmware/lib/display` or
`firmware/src/HubView.cpp`. Byte-identical PNGs across compilers and
operating systems are unproven. So `firmware/scripts/check.sh` runs `--check-baseline` locally,
but runs `firmware/scripts/sim.py` without it when the `CI` variable is set. CI still checks that
every board renders at the right size.

## Site tests (`web/`)

| Script | Does |
|---|---|
| `npm run check` | `astro check`, the type and template check |
| `npm test` | `tsx --test tests/*.test.ts` in `web/` |
| `npm run build` | Runs `web/scripts/check-firmware.ts` (checks a packaged `web/public/firmware/` if present), then `astro build` |
| `npm run models [id ...]` | Rebuilds `web/public/models/<id>.glb` from `web/models/<id>/model.yaml`. Not part of `npm test` |

The 3D model tests run under `npm test`. None opens a browser or WebGL:

| File | Covers |
|---|---|
| `web/tests/models.test.ts` | STL parsing, `model.yaml` validation with key paths, orientation, simplify and size checks |
| `web/tests/models-build.test.ts` | A build from local fixtures: hash check, offsets, determinism, compression |
| `web/tests/devices.test.ts` | Each model, its GLB and its `web/src/lib/device3d/devices/<id>.ts` agree on ids, screen pixels, round and mono flags, materials |
| `web/tests/lineup.test.ts` | Which 3D entries the home page shows |

After a model, look or viewer change, check the views in a browser by hand
(`npm run dev` in `web/`, then `/three-js-test`). A passing test is not a
rendering check.

## CI (`.github/workflows/ci.yml`)

The workflow runs on pull requests and on pushes to `main`.

| Job | Does |
|---|---|
| `envs` | `firmware/scripts/list_envs.py` lists every `[env:*]` except `native`, `sim` and `sim-clock` |
| `build` | Matrix: `pio run -e <env>` per env, with no `firmware/secrets.yaml`, so OTA is off |
| `test` | Builds every env, runs `firmware/scripts/check.sh` (native tests, Python tests, screenshots), then a packaging dry run into a temporary directory |
| `web` | `npm ci`, `check`, `test`, `build` in `web/` |

The composite action `.github/actions/setup` installs Python 3.12 and
`firmware/requirements.txt`, caches `~/.platformio`, and sets up Node 22 when
asked. The release workflow uses the same action. See
[flashing-and-ota.md](flashing-and-ota.md#releases).

## Before you claim something works

- State what ran: the command, the env and the result.
- A successful compile is the only claim for `stopwatch`, `cyd`, `cyd2usb`,
  `cydusbc`, `jc2432w328` and `x4` until someone runs them on hardware. A
  simulated PNG is not display rendering.
- Report physical checks as pending unless you or the user observed them. Record
  them in [../TODO.md](../TODO.md).
- Do not quote battery life. None has been measured.
