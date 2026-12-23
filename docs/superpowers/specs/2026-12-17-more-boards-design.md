# More boards, SD storage and host screenshots: design

Date: 2026-12-17. Status: awaiting approval. Research: `docs/hardware/*.md`.

## Intent

A project started from this template should build and show its status screen on more
hardware out of the box: common Cheap Yellow Display (CYD) boards, the M5Stack StopWatch
(as the pattern for round displays) and the XTEINK X4 (as the pattern for e-ink). Nobody
tests hardware in this work, so every new board ships as "compiles, hardware pending".

## Goals

- New board rows and envs: `cyd` (ESP32-2432S028R, ILI9341), `cyd2usb` (2-USB, ST7789),
  `cydusbc` (USB-C only 028 "Rv2", ILI9341), `jc2432w328` (ST7789, capacitive touch),
  `stopwatch` (M5Stack StopWatch), `x4` (XTEINK X4).
- The default app's status screen, splash, bond-reset and fatal screens render correctly at
  240x135, 320x240, 466x466 round and 800x480 1-bit.
- Touch: screen zones act as buttons so gestures work unchanged; raw coordinates are also
  available from the board layer.
- A general SD card module (`lib/storage`), off by default, usable on any board row that
  declares SD pins (X4 and all CYDs here).
- Host rendering of the real display code to PNG for every board geometry, with no window,
  no account and no system packages.

## Non-goals

- Wokwi and QEMU integration (documented in `docs/hardware/simulation.md` only).
- An interactive SDL window (needs `libsdl2-dev`, which is not installed here; documented).
- ESP32-S3 RGB-parallel CYDs, 3248S035, 2432S024/032: documented, no rows.
- Bumping M5Unified/M5GFX (0.3.x changes rotation on every board).
- E-ink grayscale, partial-window refresh, or UC8179-controller X4 units.
- Using the SD card in the default app beyond a boot log line.

## Anti-goals

- No claim that any new board works. Docs and `TODO.md` say "compiles; pending".
- The web installer must never offer an X4 image: writing bootloader or partition table to
  an X4 can destroy per-unit data or meet a USB-locked unit.
- No GPL code (rules out GxEPD2). No change to the HID descriptor.

## Approaches considered

1. **One driver per display family behind a small `Screen` seam (chosen).** `lib/board`
   gains `BoardLgfx.cpp` (CYD) and `BoardXteink.cpp` (X4) next to the existing M5 and GPIO
   drivers. `lib/display` stops taking `M5GFX&` and instead takes a `Screen`: size, shape,
   colour depth and a `show(canvas)` function. Boards and the host renderer each supply
   one. Cost: `Display` and `StatusView` layout must become size-aware.
2. **Everything through M5GFX panel objects**, including the X4 via `Panel_SSD1677`.
   Rejected: that panel class needs 96 KB of RAM on a C3 with no PSRAM, and the host cannot
   build a real `M5GFX` object without SDL.
3. **A separate UI per board.** Rejected: three copies of the status screen is the
   duplication this template exists to avoid.

## Design

### Board table (`boards/boards.yaml`, `scripts/config/boards.py`)

- `driver`: `m5`, `gpio`, `lgfx`, `xteink`. Emitted as `BOARD_DRIVER_<X>`.
- `display`: `false` or a map `{width, height, round: bool, mono: bool}` in the orientation
  the app uses. Emits `BOARD_HAS_DISPLAY`, `BOARD_DISPLAY_W/H`, `BOARD_DISPLAY_ROUND`,
  `BOARD_DISPLAY_MONO`. `sticks3` becomes `{width: 240, height: 135}`.
- `lgfx` rows add `panel: {type: ili9341|st7789, invert, bgr, rotation, spi: {sck, mosi,
  miso, cs, dc, rst, hz}, backlight: {pin, active_high}}` and `touch: {type:
  xpt2046|cst816s, pins..., calibration}`. Colour inversion and order are one-word edits
  because sources disagree for the 2-USB board.
- `m5` rows add `m5_board` (the `m5::board_t` name the detect-retry check expects) and
  `rotation`. The Stick-S3-only check in `BoardM5.cpp` becomes per-board.
- `touch_zones: N` (0 or 2 here): the screen is split into N equal vertical strips that
  count as buttons after any physical ones. `button_count()` includes them.
- `sd: {cs, sck, miso, mosi}` on boards with a card slot. Emits `BOARD_HAS_SD` and pins.
- `installer: false` on `x4` keeps it out of web-installer manifests and `index.json`.
- Unknown keys and missing required keys are errors with the key path, tested in
  `scripts/tests`. `chip` stays one of the three the packager can parse.

### Board layer (`lib/board`)

- `Board.h` replaces `M5GFX& display()` with `display::Screen& screen()` and adds, under
  `BOARD_HAS_TOUCH`, `struct TouchPoint {bool down; int16_t x, y;}` and `TouchPoint touch()`
  (screen coordinates after rotation and calibration). `isPressed(i)` covers physical
  buttons first, then touch zones.
- `BoardLgfx.cpp`: an `lgfx::LGFX_Device` subclass configured from the `BOARD_*` macros.
  Two small helpers, ported from upstream LovyanGFX (MIT/BSD, attributed), live beside it:
  `Panel_ILI9341.h` and `Touch_XPT2046.h`, because the pinned M5GFX lacks both. RGB LED is
  active-low on CYD; `led` gains `active_low` and per-channel pins are out of scope (the
  status LED uses the one pin given).
- `BoardXteink.cpp`: buttons from the two ADC ladders and the power pin, in the order
  Confirm, Back, Left, Right, Up, Down, Power; battery percent from the ADC; USB-present as
  `charging()`; the power latch held on at boot. Thresholds are named constants taken from
  `docs/hardware/xteink-x4.md`. The ladder decode is a pure header, host-tested.
- `lib/epd`: an in-house SSD1677 driver (init, full refresh, fast refresh, sleep) ported
  from the MIT open-x4 SDK, streaming a 1-bit 800x480 sprite buffer with no second
  framebuffer. Uses the Arduino `SPI` object with transactions so the SD card can share
  the bus.

### Display (`lib/display`, `src/StatusView`)

- `Screen.h` (pure interface): `width`, `height`, `round`, `mono`, `virtual show(M5Canvas&)`,
  `virtual setBrightness(uint8_t)`.
- `Layout.h` (pure, host-tested): from a `Screen` computes the safe rectangle (the
  inscribed square for a round panel) and an integer scale (1 below 480 px wide, 2 up to
  799, 3 from 800). `Display` and `StatusView` position everything from the layout, not
  from the constants 240 and 135. On 240x135 the output must stay pixel-identical to today.
- Mono screens: the canvas is 1-bit; `Theme` supplies a two-colour mapping; the splash is
  one frame, not an animation; `StatusView` already redraws only on model change, and on
  mono it also rate-limits pushes (a full e-ink refresh blocks for about a second).
- The macro-clicker example keeps building on `sticks3` with the new `begin(Screen&)`.

### Touch zones (`lib/input/src/TouchZones.h`)

Pure, header-only, host-tested: point and screen width in, zone index or none out.

### Storage (`lib/storage`, `FEATURE_SD`)

- `config.yaml` section `sd: {enabled: false}`; the feature also needs a board with `sd`.
- `Storage.h`: `begin()`, `mounted()`, `totalBytes()`, `usedBytes()`, `exists`, `remove`,
  `readText(path, buf, cap)`, `writeText`, `appendText`, `list(dir, callback)`. Built on
  Arduino-ESP32's bundled `SD` library, so no new dependency. Never blocks boot: a missing
  card logs once and `mounted()` stays false.
- The default app logs card size at boot when enabled. Nothing else uses it.

### Build facts (`platformio.ini`)

- CYD envs: `esp32dev`, `min_spiffs.csv` (BLE + WiFi + display will not fit the default
  1.3 MB slot), M5GFX only (no M5Unified).
- `stopwatch`: `esp32-s3-devkitc-1`, 16 MB, `qio_opi`, `default_16MB.csv`, USB CDC flags,
  M5Unified + M5GFX.
- `x4`: `esp32-c3-devkitm-1`, 16 MB, a checked-in partition CSV that mirrors the stock
  layout exactly, USB CDC flags, M5GFX for the sprite only.
- `default_envs`, `scripts/list_envs.py` and CI pick the new envs up; the release packager
  skips `installer: false` boards.

### Host screenshots (`sim` env)

- A second native env builds M5GFX's software renderer (`-DLGFX_LINUX_FB`, `M5GFX.cpp`
  excluded) plus the real `lib/display` and `src/StatusView.cpp`, and writes one PNG per
  board geometry and screen (status, splash, hold, fatal) into `.pio/sim/`.
- It must work from a clean checkout (no symlinks into `.pio`).
- `scripts/sim.sh` runs it; `scripts/check.sh` runs it and asserts each PNG exists with the
  expected size. Round boards get a circular mask so clipping is visible. Reference images
  are committed under `docs/hardware/screens/` for the docs; byte-equality across
  compilers is not asserted.

### Docs

`docs/boards.md` (tables, add-a-board steps for each driver), `docs/modules.md`,
`docs/testing.md` (sim), `docs/configuration.md` (`sd`), `README.md`, `AGENTS.md`
(targets, module boundaries, sources of truth), `TODO.md` (per-board physical checks,
including: X4 lock status and full flash backup before first flash, X4 controller
identity, CYD colour inversion, StopWatch touch-chip revision and BLE).

## Calls I made (correct me)

- CYD buttons are the two touch zones; the BOOT pin is not a button on those boards.
- `cydusbc` is a guess at the owner's USB-C board (same pins as `cyd`); the row may need a
  different panel type once the board is identified.
- X4 is built in CI but never offered by the web installer; flashing is manual, app-only at
  `0x10000`, after a backup.
- `jc2432w328` is included because the pinned M5GFX already has its panel and touch
  classes; larger and S3 CYDs are left as documentation.
- The interactive desktop window is left for later.

Settled after the design review (also my calls):

- **X4 memory.** The 48 KB 1-bit sprite stays. The `epd` driver writes row ranges
  (`writeRows(y0, count, data)`), so a later banded renderer needs no interface change. If
  the sprite cannot be allocated the app logs it and runs without a screen, as today. No
  CI heap budget: only hardware can answer this, and `TODO.md` lists it.
- **StopWatch revision.** The row targets v1.0 / v1.0.1 (CST820) units, which the pinned
  M5GFX detects. Newer CST9217 units are documented as needing M5GFX 0.3.x.
- **Buttons.** `config.yaml` `buttons` counts every board button, touch zones included.
  The X4's seven buttons are all bindable by listing seven entries; the default config
  binds the first two (Confirm, Back) and leaves the rest unassigned.
- **240x135 regression.** The `sim` env is built first, against the current display code,
  and its 240x135 PNGs are kept as a baseline. After the layout refactor the same machine
  must reproduce them byte for byte. This is a one-time build check, not a CI assertion.
- **Flash overflow.** If a CYD env does not fit `min_spiffs.csv` the build stops and the
  result is reported; no feature is switched off silently.
- **Packaging.** `x4` is built in CI. A unit test fails if an `installer: false` board
  appears in a manifest or `index.json`.
- **CI scope.** Every firmware env builds in CI. The `sim` env takes its geometries from
  the `display` maps in `boards/boards.yaml`, not from a list of its own.

## Left to the builder

Exact layout arithmetic, macro names beyond those listed, how `M5GFX.cpp` is excluded in
the `sim` env, e-ink refresh cadence, and file splits needed to stay under 300 lines.

## Verification

Every env builds; `bash scripts/check.sh` passes including the sim PNG checks; the 240x135
status PNG is compared by eye with the others for layout. No hardware claims.
