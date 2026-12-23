# Simulating devices without hardware

Goal: run tests and demos with no physical device and **no outside account**.
Status of every claim is marked **[ran]** (executed on this Linux host on
2026-12-17) or **[read]** (taken from docs or source, not executed).

## Recommendation

1. **Built: headless software rendering with M5GFX** (`LGFX_Sprite`/`M5Canvas`
   compiled on the host, no SDL, no window, PNG out), as `env:sim` and
   `firmware/scripts/sim.py`. It is dependency-free and works in CI. This is the only
   option implemented.
2. **Optional, for humans: the M5GFX SDL backend** for an interactive window
   with keyboard-as-buttons. Needs SDL2 dev headers; **not** tested here.
3. **Later: Wokwi** (see the last section) for whole-firmware simulation. Needs
   an account/token, so it is deferred.
4. QEMU is not worth adding: no BLE, no WiFi, no display, no I2C/SPI.

## Comparison

| Option | Account | Runs real firmware | Display | BLE/WiFi | Verdict |
|---|---|---|---|---|---|
| M5GFX software sprite, native | no | no (UI code only) | yes, to PNG | n/a | **adopt** [ran] |
| M5GFX SDL window, native | no | no (UI code only) | yes, window | n/a | optional [read] |
| Espressif QEMU | no | yes (ESP32/S3/C3) | RGB framebuffer only | no | skip [read] |
| Wokwi | yes (token) | yes | ILI9341 etc. | WiFi gateway; BLE no | later [read] |
| Renode | no | partly | no | no | skip [read] |
| ArduinoFake / own stubs | no | no | no | no | already have `native` |

## 1. M5GFX on the host

### Findings

- Local source: `firmware/.pio/libdeps/sticks3/M5GFX/` (0.2.36). Its `library.json` lists
  `"platforms": ["espressif32", "native"]`. [read]
- `src/lgfx/v1/platforms/common.hpp` picks the desktop back end: SDL if
  `<SDL2/SDL.h>` or `<SDL.h>` is found (or `-DLGFX_SDL`), OpenCV if present,
  Linux framebuffer with `-DLGFX_LINUX_FB`, otherwise `#error unknown
  platform...`. [read] So without SDL headers you must pass `-DLGFX_LINUX_FB`.
- **Software-only works** [ran]: with `-DLGFX_LINUX_FB`, everything except
  `M5GFX.cpp` (the board autodetect, which needs `Panel_sdl`) compiles and
  links with plain `g++`. `M5Canvas` (an `LGFX_Sprite`) allocates, draws text and
  rectangles with the built-in fonts, and `createPng` encodes it. Two runs gave
  the same SHA-256 (`fb6a1dcd...f971b82`), so output is deterministic.
- `createPng(&len)` with default arguments returns `nullptr`; pass the size:
  `createPng(&len, 0, 0, c.width(), c.height())`. [ran]
- **The real project code renders on the host** [ran]: `firmware/lib/display/src/Display.cpp`
  and `Draw.cpp` compiled unchanged with `-DFEATURE_DISPLAY=1`, `-Ifirmware/test/stubs`
  (the existing Arduino stub), `-Ifirmware/lib/display/src` and `-Ifirmware/lib/core/src`.
  `Display::header("Template","BLE ok",87,true)` (a run of the former ESP32 Starter code) on a
  240x135 canvas produced a
  correct PNG (marker, title, status, `CHG`, `87%`, battery icon).
- Limit: `Display::begin(M5GFX&, ...)` needs a real `M5GFX` panel object, which
  needs `M5GFX.cpp`, which needs SDL. The proof used the canvas directly
  (`setColorDepth(16); createSprite(240,135)`) and skipped `begin()`/`push()`.
  To snapshot-test through `begin()` the display class should take its target
  through a small seam (for example, `begin(lgfx::LovyanGFX& target, ...)`:
  `M5GFX` and any sprite both derive from it). Not done; do not change
  `Display.h` without a request. (Later done: `display::Screen` is that seam.)
- Any resolution or colour depth works as a sprite: 240x135, 320x240, 480x320,
  466x466, 800x480; `setColorDepth(1)` gives 1-bit for e-ink. A round panel has
  no native shape in a sprite: draw the circular mask yourself (fill outside a
  circle with the background). [read] The SDL back end sizes its window from
  `M5GFX_BOARD` (for example `board_M5Paper`, `board_M5StickCPlus`); there are
  no board constants for most of this repo's devices, so sizes come from the
  sprite or from `M5GFX_SCALE`/`M5GFX_ROTATION`. [read]
- SDL back end details [read]: `lgfx::Panel_sdl::main(user_func, 128)` runs the
  app on a thread; flags `-DM5GFX_SCALE=n`, `-DM5GFX_ROTATION=n`,
  `-DM5GFX_BOARD=board_X`, `-DM5GFX_SHOW_FRAME`, `-DM5GFX_BACK_COLOR`; link
  `-lSDL2`. Keys: `Panel_sdl::addKeyCodeMapping(SDLK_x, gpio)` maps a key to an
  emulated GPIO (arrows map to GPIO 36-39 by default); `Ctrl`+`R`/`L` rotates
  the frame, `Ctrl`+`1..6` scales. Buttons in this firmware live in `firmware/lib/board`
  (`BoardM5.cpp`, `BoardLgfx.cpp`, `BoardXteink.cpp`), so an SDL demo would need a third board
  driver that reads these emulated GPIOs.
- Headless SDL [read, untested]: `SDL_VIDEODRIVER=dummy` or `offscreen` are
  standard SDL2 settings, and `LGFX` can read pixels back, so snapshots from the
  SDL path should work, but the software sprite path makes this unnecessary.
- This machine [ran]: `sdl2-config` not found, `pkg-config sdl2` not found,
  `/usr/include/SDL2` absent. Only the runtime `libsdl2-2.0-0` (2.30.0) is
  installed. So the SDL window path could **not** be built here. To enable it:
  `sudo apt install libsdl2-dev` (not done).
- M5Unified has `examples/PlatformIO_SDL` too [read]; it is the same recipe plus
  `M5Unified` (`M5.begin()` on SDL maps to `M5GFX` autodetect). Not tried.

### What was built

An earlier scratch recipe (a `lgfx_soft` wrapper library with a symlinked
`src`, then a plain `g++` line) was replaced by a version that adds nothing to the source tree and uses
the stock `m5stack/M5GFX` package:

- `[env:sim]` in `firmware/platformio.ini`: `platform = native`, `-DLGFX_LINUX_FB`,
  `lib_deps = m5stack/M5GFX@0.2.36`, sources `firmware/sim/main.cpp` and
  `firmware/src/StatusView.cpp`, with `firmware/lib/display` compiled unchanged. It is not a
  firmware env, and `firmware/scripts/list_envs.py` skips it. `SIM_BOARD=<id>` picks the
  board table row.
- `firmware/scripts/sim_build.py` (a `pre:` script): a build middleware that drops
  `M5GFX.cpp` from the library (it needs SDL or hardware) and force-includes
  `firmware/sim/include/M5GFX.h`, which supplies only `M5Canvas`.
- `firmware/sim/main.cpp`: implements `display::Screen` by PNG-encoding the canvas
  (`createPng`), draws the status, splash, hold and fatal screens, and masks
  the outside of a round panel in grey.
- `firmware/scripts/sim.py`: builds `env:sim` once per board with a display, runs the
  program and fails unless each PNG has the board's size. `--check-baseline`
  compares the `sticks3` PNGs to `firmware/sim/baseline/` byte for byte.

Output goes to `firmware/.pio/sim/<board>-<screen>.png`. Round 466x466, 320x240 and 1-bit
800x480 profiles all render this way. Cross-OS and cross-compiler byte
stability is **unverified**, so `firmware/scripts/check.sh` skips the baseline compare
when `CI` is set. A snapshot proves layout only: not panel colour order,
brightness, SPI speed, e-ink refresh or touch. Report those as pending.

Not built: the SDL window, golden-file tests for the new boards, QEMU and
Wokwi. They stay listed in [../../TODO.md](../../TODO.md#follow-ups).

## 2. Espressif QEMU

Read only [read]. Source: `github.com/espressif/qemu` (wiki now points to
`espressif/esp-toolchain-docs/qemu`).

- Chips: ESP32, ESP32-S3, ESP32-C3 (`qemu-system-xtensa`,
  `qemu-system-riscv32`).
- Emulated: UART, interrupt matrix, eFuse, RNG, SPI NOR flash with MMU and
  encryption, AES/SHA/RSA, timer groups, TWAI, OpenCores Ethernet, PSRAM
  (QPI/OPI where applicable), GDMA/SysTimer (S3/C3), SD/MMC and LEDC (ESP32),
  an emulated RGB framebuffer.
- **Not emulated:** WiFi, BLE, USB, I2C, I2S, RMT, GP-SPI, ULP, GPIO matrix.
  Espressif states they do not formally support it.
- Binaries: GitHub Releases of `espressif/qemu`, or ESP-IDF's
  `idf_tools.py install qemu-xtensa qemu-riscv32` (no account). I did not
  verify the current release asset names or install.
- Launch recipe: build a merged flash image and run
  `qemu-system-xtensa -nographic -machine esp32s3 -drive file=flash.bin,if=mtd,format=raw`.
  PlatformIO has no built-in QEMU launcher; this would be a custom script.
  Note this repo forbids merged images for the *installer*; a merged image for
  QEMU only is a separate throwaway artifact.
- Fit: this firmware is WiFi/Improv plus an SPI/I2C display via
  M5GFX. QEMU can boot it to `setup()` and show serial logs, but nothing
  visible would render. **Verdict: skip.**

## 3. Wokwi (deferred)

See "Later: Wokwi" below.

## 4. Other account-free options

- **Renode** [read]: Antmicro's open-source emulator. Changelog 1.15.0 (2024-03)
  mentions Espressif ESP32 translation support; ESP32-S3 appears only as a
  community work-in-progress (`xobs/renode-esp32s3`, last seen 2023) needing the
  boot ROM; no ESP32-C3 evidence found. No Arduino or display peripherals.
  **Verdict: skip.**
- **PlatformIO `native` + ArduinoFake / our stubs** [read/already in repo]: fine
  for pure logic, which is what `native` does today. Does not render. **Keep as is.**
- **LVGL simulator**: not applicable, the firmware does not use LVGL.
- **M5GFX SDL window** is covered in section 1.
- **ESP-IDF `linux` target** [read]: runs IDF components on the host, but the
  Arduino-ESP32 core is not supported there. **Skip.**

## Later: Wokwi

Why deferred: it needs a Wokwi account and an API token for the CLI, which the
owner wants to avoid for now.

What was found [read]:

- `wokwi-cli` installs with `curl -L https://wokwi.com/ci/install.sh | sh`
  (Windows: `iwr https://wokwi.com/ci/install.ps1 -useb | iex`), or a binary
  from GitHub Releases. There is also a VS Code extension. Both read
  `wokwi.toml` and `diagram.json`. CI auth uses the `WOKWI_CLI_TOKEN`
  environment variable (from the Wokwi site) [not on the install page; from
  memory of Wokwi docs, verify].
- Free simulation time is capped: 50 min per rolling 30 days on Free (Hobby
  200, Hobby+ 500, Pro 2,000), with 5 min maximum per CI session on Free.
- Wokwi simulates ESP32, ESP32-S3 and ESP32-C3, ILI9341-class displays,
  buttons and a WiFi gateway. BLE is not simulated as far as known [verify].
  It has no models for the e-ink XTEINK X4 or the M5 round display; custom
  chips would be needed. Licence terms for the CLI and services were not read.

Files to add later:

```toml
# wokwi.toml
[wokwi]
version = 1
firmware = '.pio/build/<env>/firmware.bin'
elf = '.pio/build/<env>/firmware.elf'
```

`diagram.json` would hold an `esp32-s3-devkitc-1` part, a `wokwi-ili9341` for
CYD variants, pushbuttons wired to the board's GPIOs from `firmware/boards/boards.yaml`
(generate it from that file, never hand-copy pins), and a `serial` check for
`wokwi-cli --expect-text`. CI would add a `WOKWI_CLI_TOKEN` repo secret.

## Sources

- M5GFX 0.2.36 local source: `firmware/.pio/libdeps/sticks3/M5GFX/` (`library.json`,
  `src/lgfx/v1/platforms/common.hpp`, `.../sdl/Panel_sdl.inl`,
  `examples/PlatformIO_SDL/`)
- https://github.com/m5stack/M5GFX
- https://github.com/espressif/qemu
- https://github.com/espressif/esp-toolchain-docs/blob/main/qemu/README.md
- https://docs.wokwi.com/wokwi-ci/getting-started
- https://docs.wokwi.com/wokwi-ci/cli-installation
- https://github.com/antmicro/tlib/pull/13
- https://git.xobs.io/xobs/renode-esp32s3
- https://github.com/renode/renode
