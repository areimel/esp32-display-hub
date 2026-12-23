# ESP32 Starter

A PlatformIO and Arduino template for ESP32 firmware. Clone it, edit
`config.yaml`, and build for your board. Optional modules (Bluetooth LE HID,
WiFi with Improv provisioning, development OTA, display) are compiled in from
that one file, and a static site installs the firmware from the browser with
ESP Web Tools.

Hardware behavior is almost entirely unverified. One boot of the default app
has been observed on a Stick-S3 over USB serial, and the NM-TV-154's screen,
touch pad, WiFi, NTP and weather were seen working on one unit, as were the
NerdMiner Stick's screen, buttons, Bluetooth pairing and WiFi (details in
[TODO.md](TODO.md)); everything else, on every board, is pending and listed
there. Nothing else has been seen running this firmware: the CYD, StopWatch and
XTEINK X4 among them.

## Quick start

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/pio run -e sticks3        # or any env in the table below
.venv/bin/pio device list           # identify the board before flashing
.venv/bin/pio run -e sticks3 -t upload
```

On Windows use `.venv\Scripts\pio` and `.venv\Scripts\pip`. The Python
environment that runs PlatformIO must contain PyYAML (`requirements.txt`).

The default app maps each button's single, double and long press to a key combo
sent over Bluetooth, shows status on the display when the board has one, and
logs to serial. [docs/getting-started.md](docs/getting-started.md) walks through
the first build, serial output, pairing and WiFi.

## Boards

| Env | Board | Chip | Buttons | Display | SD | Battery |
|---|---|---|---|---|---|---|
| `sticks3` | M5Stack Stick-S3 | ESP32-S3 | 2 | 240x135 | no | yes |
| `stopwatch` | M5Stack StopWatch | ESP32-S3 | 2 | 466x466 round AMOLED, touch | no | yes |
| `esp32s3` | ESP32-S3 DevKitC-1 | ESP32-S3 | 1 (BOOT) | no | no | no |
| `esp32c3` | ESP32-C3 DevKitM-1 | ESP32-C3 | 1 (BOOT) | no | no | no |
| `esp32` | ESP32 DevKit (classic) | ESP32 | 1 (BOOT) | no | no | no |
| `cyd` | CYD ESP32-2432S028R | ESP32 | 2 touch zones | 320x240, touch | yes | no |
| `cyd2usb` | CYD 2-USB | ESP32 | 2 touch zones | 320x240, touch | yes | no |
| `cydusbc` | CYD USB-C | ESP32 | 2 touch zones | 320x240, touch | yes | no |
| `jc2432w328` | Guition JC2432W328 | ESP32 | 2 touch zones | 320x240, touch | yes | no |
| `x4` | XTEINK X4 | ESP32-C3 | 7 | 800x480 e-ink | yes | yes |
| `nmtv` | NMTech NM-TV-154 (ST7789) | ESP32 | 1 touch pad | 240x240 | no | no |
| `nerdstick` | NerdMiner Stick (T-Display-S3 pinout) | ESP32-S3 | 2 | 320x170 | no | no |
| `sticks3-macro` | Stick-S3 running the macro clicker example | ESP32-S3 | 2 | 240x135 | no | yes |
| `nmtv-clock` | NM-TV-154 running the desk clock example | ESP32 | 1 touch pad | 240x240 | no | no |
| `nerdstick-clock` | NerdMiner Stick running the desk clock example | ESP32-S3 | 2 | 320x170 | no | no |
| `native`, `sim`, `sim-clock` | Host unit tests, host screenshots | - | - | - | - | - |

Only the Stick-S3, NM-TV-154 and NerdMiner Stick have run the firmware. The other new boards compile; see
[docs/boards.md](docs/boards.md#what-is-verified) and the simulated
[screenshots](docs/boards.md#screenshots-simulated). The X4 is built in CI but
never put in the web installer, and needs a backup before a first flash. The
NM-TV-154 ships with licensed stock firmware and a web install erases it: [back it up first](docs/hardware/nmtv.md#4-backup-and-restore-do-this-first).
The NerdMiner Stick looks like a Stick-S3 but needs
[its own build](docs/hardware/nerdstick.md).

Pins, memory, flash facts and add-a-board steps are in
[docs/boards.md](docs/boards.md). `sticks3-macro` builds
[examples/macro-clicker](examples/macro-clicker/README.md), the original
profile and macro device, on top of the same modules. `nmtv-clock` builds
[examples/desk-clock](examples/desk-clock/README.md), a clock with weather that
is board-agnostic; `nerdstick-clock` builds it for the NerdMiner Stick.

## Modules

| Module | Purpose | Gated by |
|---|---|---|
| `lib/core` | `LOG_*` macros and the `Every` periodic gate | always |
| `lib/board` | Four drivers (M5, GPIO, LGFX, X4): buttons, touch, battery, LED, screen | always |
| `lib/input` | `Gesture`, touch zones, ADC button ladders | always |
| `lib/store` | `Settings`: NVS-backed `uint8_t` store | always |
| `lib/ble_hid` | `BleKeyboard`: one-keystroke HID transport | `FEATURE_BLE_HID` |
| `lib/improv` | Improv Serial packet codec (pure) | always |
| `lib/net` | WiFi, Improv Serial handler, ArduinoOTA | `FEATURE_WIFI`, `FEATURE_OTA` |
| `lib/display` | Screen chrome and theme for any panel size, colour or mono | `FEATURE_DISPLAY` |
| `lib/epd` | SSD1677 e-paper driver (X4 only) | `x4` build |
| `lib/storage` | microSD read, write, list | `FEATURE_SD` |

APIs and boundaries are in [docs/modules.md](docs/modules.md).

## Commands

| Task | Command |
|---|---|
| Build one board | `.venv/bin/pio run -e esp32c3` |
| List board envs | `python scripts/list_envs.py` |
| Host C++ tests | `.venv/bin/pio test -e native` |
| Host and Python tests, screenshots | `bash scripts/check.sh` (build every board first) |
| Screenshots of every display board | `.venv/bin/python scripts/sim.py` |
| Package firmware | `.venv/bin/python scripts/package_firmware.py --output web/public/firmware` |
| Site | `cd web && npm ci && npm run check && npm test && npm run build` |

Testing details are in [docs/testing.md](docs/testing.md); flashing, recovery,
OTA and releases are in [docs/flashing-and-ota.md](docs/flashing-and-ota.md).

## Simulator

`scripts/sim.py` renders the real display code for every board with a display to
PNGs in `.pio/sim/`, on the host, with no window, device or account. It shows
layout only. See [sim/README.md](sim/README.md) and [docs/testing.md](docs/testing.md#screenshot-simulator).

The site shows boards as 3D models with the simulated screen on them, built from
M5Stack's published meshes: see [docs/hardware/3d-models.md](docs/hardware/3d-models.md)
and [CREDITS.md](CREDITS.md).

## Configuration

`config.yaml` is the source of truth for the project name, Bluetooth name,
module switches, gesture timing and button actions. It is validated during every
build, and a bad value fails the build with the path of the key. Never put
secrets in it: it is embedded in the firmware and in the published
`index.json`. OTA and development WiFi credentials go in the gitignored
`secrets.yaml`. Keys, defaults and limits: [docs/configuration.md](docs/configuration.md).

## Release builds

Release and CI builds have no `secrets.yaml`, so they ship with OTA off. Flash
size is tight on the ESP32-C3 and classic ESP32; measured figures are in
[docs/boards.md](docs/boards.md#memory).

## Starting a new project

Follow [docs/new-project-checklist.md](docs/new-project-checklist.md): rename
the project, set the repository URL and Pages base path, decide which modules
to keep, remove the macro example if unused, then cut the first tag.

## Repository layout

```
config.yaml            project, ble, wifi, ota, display, sd, gestures, buttons
secrets.example.yaml   template for the gitignored secrets.yaml
platformio.ini         shared [env] and one thin env per board
boards/boards.yaml     board capability table (pins, display, touch, SD)
lib/                   core, board, input, store, ble_hid, improv, net, display, epd, storage
sim/                   host screenshot program and 240x135 baseline
src/                   default app: main.cpp, StatusView
examples/              macro-clicker and desk-clock examples (own config, schema, env, tests)
scripts/               config generator, packager, checks, Python tests
test/                  native Unity tests and stubs
web/                   Astro site with ESP Web Tools
docs/                  guides; docs/superpowers holds design history
.github/               CI, release workflow, shared setup action
```

## Docs

| Guide | Contents |
|---|---|
| [Getting started](docs/getting-started.md) | First build, serial, pairing, WiFi |
| [Boards](docs/boards.md) | Capability table, memory, screenshots, adding a board |
| [Hardware research](docs/hardware/cyd.md) | CYD, [StopWatch](docs/hardware/m5-stopwatch.md), [XTEINK X4](docs/hardware/xteink-x4.md), [NM-TV-154](docs/hardware/nmtv.md), [NerdMiner Stick](docs/hardware/nerdstick.md), [simulation](docs/hardware/simulation.md) |
| [Desk clock example](examples/desk-clock/README.md) | Clock faces, weather and controls on the NM-TV-154 and NerdMiner Stick |
| [Configuration](docs/configuration.md) | Every `config.yaml` and `secrets.yaml` key |
| [Modules](docs/modules.md) | Module APIs, gating, boundaries |
| [Flashing and OTA](docs/flashing-and-ota.md) | Upload, web install, OTA, releases, recovery |
| [3D models](docs/hardware/3d-models.md) | Site 3D devices: use, add, remove, limits |
| [Testing](docs/testing.md) | Host tests, Python tests, site tests, CI |
| [New project checklist](docs/new-project-checklist.md) | Turning the template into your project |
| [AGENTS.md](AGENTS.md) | Rules for coding agents |
| [TODO.md](TODO.md) | Remaining physical checks |

License: see [LICENSE](LICENSE). Third-party material: [CREDITS.md](CREDITS.md).
