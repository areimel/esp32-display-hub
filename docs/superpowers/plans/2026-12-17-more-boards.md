# More Boards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add CYD, M5Stack StopWatch and XTEINK X4 board support, a general SD module and host PNG rendering of the real display code.

**Architecture:** `boards/boards.yaml` describes each board; `scripts/config/boards.py` turns a row into `BOARD_*` macros; one `lib/board` driver per display family implements `Board.h`; `lib/display` draws on a canvas sized from a `display::Screen` and hands it back to the screen to show. A native `sim` env links the same display code against M5GFX's software renderer.

**Tech Stack:** PlatformIO (pioarduino 55.03.312-1), M5GFX 0.2.36, M5Unified 0.2.29, NimBLE-Arduino 2.5.2, Arduino-ESP32 `SD`/`SPI`, Unity, Python unittest.

**Spec:** `docs/superpowers/specs/2026-12-17-more-boards-design.md`. Hardware facts: `docs/hardware/{cyd,m5-stopwatch,xteink-x4,simulation}.md`.

## Global Constraints

- Follow `AGENTS.md`: files at or under 300 lines, optional `.cpp` wrapped in its `#if`, never block on USB serial, no secrets, HID descriptor unchanged, no dependency pin bumps.
- No GPL code. Code ported from LovyanGFX or the open-x4 SDK carries a one-line attribution comment.
- No hardware claims: new boards are "compiles; hardware pending".
- `x4` never appears in web-installer manifests or `index.json`.
- On 240x135 the rendered screens stay byte-identical to the Task 1 baseline.
- Do not flash, erase or open a serial port on any device. Do not push.
- Commit subjects start with `[board-support-for-cyd-m5stack-xteink] `.

## Review Focus

- A board row with a typo'd or missing nested key (for example `panel.spi.sck`): the build stops with the key path, not a compiler error. (Task 2 tests.)
- `config.yaml` with more `buttons` entries than the board has, or fewer: extras warn, missing ones are unassigned, on boards whose count includes touch zones. (Task 2 tests.)
- Touch at x = 0, x = width - 1, x = width, negative x, and zones = 0: correct zone or none, never out of range. (Task 4 tests.)
- ADC ladder readings exactly on a threshold, at 0 and at 4095: one button or none, never two. (Task 6 tests.)
- No SD card inserted, or card removed after mount: `storage::begin()` returns false quickly, every call fails cleanly, boot continues. (Task 7, by code review; hardware pending.)

---

## Shared interfaces (every task relies on these names)

Macros from `board_defines()` (all numeric, absent drivers undefined):
`BOARD_DRIVER_M5|GPIO|LGFX|XTEINK`, `BOARD_BUTTON_COUNT` (physical + zones),
`BOARD_PHYSICAL_BUTTONS`, `BOARD_TOUCH_ZONES`, `BOARD_HAS_TOUCH`, `BOARD_HAS_DISPLAY`,
`BOARD_DISPLAY_W`, `BOARD_DISPLAY_H`, `BOARD_DISPLAY_ROUND`, `BOARD_DISPLAY_MONO`,
`BOARD_HAS_BATTERY`, `BOARD_HAS_SD`, `BOARD_LED_PIN`, `BOARD_LED_RGB`,
`BOARD_LED_ACTIVE_LOW`, `BOARD_ROTATION`, `BOARD_M5_BOARD` (bare `m5::board_t` enumerator).
The maps `panel`, `touch` and `sd` are flattened: `panel.spi.sck: 14` becomes
`BOARD_PANEL_SPI_SCK 14`; a `type: st7789` value becomes `BOARD_PANEL_TYPE_ST7789 1`.

```cpp
// lib/display/src/Screen.h (not gated by FEATURE_DISPLAY)
namespace display {
struct Screen {
  int16_t width, height; bool round, mono;
  virtual void show(M5Canvas& canvas) = 0;      // copy the canvas to the panel
  virtual void setBrightness(uint8_t) {}
};
}
// lib/display/src/Layout.h (pure)
struct Layout { int16_t x, y, w, h; uint8_t scale; };   // safe rect + integer scale
Layout makeLayout(int16_t width, int16_t height, bool round);  // 240x135 -> {0,0,240,135,1}
// lib/display/src/Display.h
void Display::begin(display::Screen& screen, uint8_t brightness);
const Layout& Display::layout() const;
// lib/board/src/Board.h
#if BOARD_HAS_DISPLAY
display::Screen& screen();
#endif
#if BOARD_HAS_TOUCH
struct TouchPoint { bool down; int16_t x, y; };
TouchPoint touch();                                  // screen coordinates
#endif
// lib/input/src/TouchZones.h (pure)
int touchZone(int16_t x, int16_t width, uint8_t zones);   // -1 when none
// lib/storage/src/Storage.h (FEATURE_SD)
namespace storage { bool begin(); bool mounted(); uint64_t totalBytes(); uint64_t usedBytes();
  bool exists(const char*); bool remove(const char*);
  int readText(const char* path, char* buf, size_t cap);   // bytes read, -1 on error
  bool writeText(const char* path, const char* text); bool appendText(const char* path, const char* text);
  bool list(const char* dir, void (*each)(const char* name, size_t size, bool isDir)); }
```

## Wave 1 (parallel)

### Task 1: `sim` env and the 240x135 baseline

**Files:** create `sim/main.cpp`, `sim/README.md`, `scripts/sim.py`; modify `platformio.ini` (`[env:sim]` only), `.gitignore` if needed.

- [ ] Build a native `sim` env per `docs/hardware/simulation.md` (software renderer, `-DLGFX_LINUX_FB`, `M5GFX.cpp` excluded) that works from a clean checkout with no symlink into `.pio`.
- [ ] `sim/main.cpp` takes `<board-id> <width> <height> <round> <mono> <outdir>` and writes `<board-id>-{status,splash,hold,fatal}.png` using the unmodified `lib/display` and `src/StatusView.cpp`.
- [ ] `scripts/sim.py` reads `boards/boards.yaml`, runs the program once per board with a display, and exits non-zero unless every PNG exists with the board's width and height (read from the PNG header). Output dir `.pio/sim/`.
- [ ] Run it for `sticks3`; copy the four PNGs to `sim/baseline/` and commit them. Run twice and confirm identical SHA-256.
- [ ] `pio run -e sticks3` and `pio test -e native` still pass. Commit.

### Task 2: board table schema, button count, `sd` section, packaging rule

**Files:** modify `boards/boards.yaml`, `scripts/config/boards.py`, `scripts/config/sections/buttons.py`, `scripts/config/sections/display.py`, `scripts/package_firmware.py`, `scripts/list_envs.py` (only if needed), `config.yaml` (commented `sd:` block); create `scripts/config/sections/sd.py`, `scripts/tests/test_boards.py`; extend `scripts/tests/test_sections.py`, `test_packaging.py`.

- [ ] Tests first: every row in `boards.yaml` validates; unknown key, missing `panel.spi.sck`, bad `driver`, bad `chip`, `touch_zones` without `touch` each raise `ConfigError` naming the key path; `button_count` is physical + zones; flattening yields the macro names above; `FEATURE_SD` is on only with `sd.enabled` and a board `sd` map; an `installer: false` board is absent from manifests and `index.json`.
- [ ] Add `validate_board(board_id, board)` called from `select_board`, the flattening in `board_defines`, and rows `cyd`, `cyd2usb`, `cydusbc`, `jc2432w328`, `stopwatch`, `x4` with values from `docs/hardware/*.md`. `sticks3` gets `display: {width: 240, height: 135}`, `m5_board: board_M5StickS3`, `rotation: 1`.
- [ ] `python -m unittest discover -s scripts/tests -v` passes; `pio run -e sticks3 -e esp32` still builds. Commit.

## Wave 2

### Task 3: `Screen` seam and size-aware layout

**Files:** create `lib/display/src/Screen.h`, `Layout.h`, `test/test_layout/test_main.cpp`; modify `lib/display/src/{Display.h,Display.cpp,Draw.h,Draw.cpp,Theme.h}`, `src/StatusView.cpp`, `src/main.cpp`, `lib/board/src/{Board.h,BoardM5.cpp}`, `examples/macro-clicker/src/*.cpp` (only what `begin(Screen&)` requires), `sim/main.cpp`.

- [ ] Layout tests: 240x135 -> `{0,0,240,135,1}`; 320x240 scale 1 with the safe rect inside the screen; 466x466 round -> a rect inside the inscribed square of side 329, centred; 800x480 -> scale 3; every result lies within the screen.
- [ ] Implement the interfaces above. `BoardM5.cpp` provides the `Screen`. Mono: 1-bit canvas, two-colour theme mapping, single-frame splash, rate-limited pushes.
- [ ] `scripts/sim.py` output for `sticks3` matches `sim/baseline/` byte for byte; sim also renders 320x240, 466x466 round (masked) and 800x480 mono without clipping (look at the PNGs).
- [ ] `sticks3`, `sticks3-macro`, `esp32s3`, `esp32c3`, `esp32` build; native tests pass. Commit.

## Wave 3 (parallel; each task appends only its own `[env:*]` stanzas)

### Task 4: CYD driver and touch zones
**Files:** create `lib/board/src/{BoardLgfx.cpp,Panel_ILI9341.h,Touch_XPT2046.h}`, `lib/input/src/TouchZones.h`, `test/test_touch_zones/test_main.cpp`; modify `platformio.ini` (`cyd`, `cyd2usb`, `cydusbc`, `jc2432w328`).
- [ ] Zone tests for the Review Focus inputs. Driver from `docs/hardware/cyd.md`, configured only by `BOARD_*` macros. `isPressed(i)` maps zones after physical buttons. All four envs build with the default `config.yaml`; report `Flash:` and `firmware.bin` size. Commit.

### Task 5: StopWatch
**Files:** modify `lib/board/src/BoardM5.cpp`, `platformio.ini` (`stopwatch`).
- [ ] Detect-retry compares against `m5::board_t::BOARD_M5_BOARD`; rotation from `BOARD_ROTATION`; `Screen` reports the real panel size and `round`. `stopwatch`, `sticks3`, `sticks3-macro` build. Commit.

### Task 6: XTEINK X4
**Files:** create `lib/epd/src/{Ssd1677.h,Ssd1677.cpp}`, `lib/board/src/BoardXteink.cpp`, `lib/input/src/AdcLadder.h`, `test/test_adc_ladder/test_main.cpp`, `boards/partitions/xteink_x4.csv`; modify `platformio.ini` (`x4`, native `lib_ignore`).
- [ ] Ladder tests for the Review Focus inputs. `Ssd1677`: `begin`, `writeRows(y0, count, data)`, `refresh(bool fast)`, `sleep()`, shared `SPI` with transactions. Partition CSV mirrors the stock layout in `docs/hardware/xteink-x4.md`. `x4` builds. Commit.

### Task 7: storage module
**Files:** create `lib/storage/src/{Storage.h,Storage.cpp}`; modify `src/main.cpp` (boot log line under `FEATURE_SD`), `platformio.ini` native `lib_ignore`.
- [ ] Implement the interface on Arduino `SD` with pins from `BOARD_SD_*`; on the X4 it uses the same `SPI` object as the display. Build `cyd2usb` and `x4` with `sd.enabled: true` in a temporary config, and all envs with it off. Commit.

## Wave 4

### Task 8: docs, CI and final verification
**Files:** `docs/{boards,modules,testing,configuration,getting-started}.md`, `README.md`, `AGENTS.md`, `TODO.md`, `scripts/check.sh`, `.github/workflows/*`, `docs/hardware/screens/*.png`.
- [ ] Update tables, add-a-board steps per driver, the `sim` workflow, per-board physical checks (including X4 lock status, backup and controller identity). `check.sh` and CI run `scripts/sim.py`. Every env builds; `bash scripts/check.sh` passes. Commit.
