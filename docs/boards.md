# Boards

Pick the env that matches your hardware, or add a row for a new board. Facts
are split on purpose. `firmware/boards/boards.yaml` says what the hardware has.
`firmware/platformio.ini` says how to build for it. Nothing is stated twice.

## Capability table (`firmware/boards/boards.yaml`)

| Env / board id | Label | Chip | Driver | Buttons | Display | Touch | SD | Battery |
|---|---|---|---|---|---|---|---|---|
| `sticks3` | M5Stack Stick-S3 | ESP32-S3 | `m5` | 2 | 240x135 | no | no | yes |
| `stopwatch` | M5Stack StopWatch | ESP32-S3 | `m5` | 2 | 466x466 round AMOLED | M5Unified | no | yes |
| `cyd` | CYD ESP32-2432S028R | ESP32 | `lgfx` | 2 touch zones | 320x240 ILI9341 | XPT2046 | yes | no |
| `cyd2usb` | CYD 2-USB | ESP32 | `lgfx` | 2 touch zones | 320x240 ST7789 | XPT2046 | yes | no |
| `cydusbc` | CYD USB-C | ESP32 | `lgfx` | 2 touch zones | 320x240 ILI9341 | XPT2046 | yes | no |
| `jc2432w328` | Guition JC2432W328 | ESP32 | `lgfx` | 2 touch zones | 320x240 ST7789 | CST816S | yes | no |
| `x4` | XTEINK X4 | ESP32-C3 | `xteink` | 7 | 800x480 e-ink, 1-bit | no | yes | yes |
| `nmtv` | NMTech NM-TV-154 (ST7789) | ESP32 | `lgfx` | 1 touch pad on GPIO 32 | 240x240 ST7789 | touch pad | no | no |
| `nerdstick` | NerdMiner Stick (T-Display-S3 pinout) | ESP32-S3 | `lgfx` | 2 on GPIO 0 and 14 | 320x170 ST7789, 8-bit parallel | no | no | no |

The table lists the rows that exist in `firmware/boards/boards.yaml`. `x4` sets
`installer: false`, so it is built but never packaged. `nmtv` and `nerdstick` set
`installer: true`. The other rows have no `installer` key, which means they are
packaged by default.

The driver names are `m5` (M5Unified), `lgfx` (LovyanGFX, through M5GFX) and
`xteink` (the X4's e-paper board). Any board that uses a GPIO button directly
does so through `lgfx`: its `button_pins` are read active-low with the internal
pull-up. A `touch_pads` GPIO is read with `touchRead()` and counts as a button
when the reading drops below its baseline. A `touch_zones` count splits the
screen into equal strips, and each strip is a button. The X4's seven buttons,
in board order, are Confirm, Back, Left, Right, Up, Down and Power.

Pin assignments come from standard board layouts, or from the research in
[docs/hardware/](hardware/). The CYD, StopWatch and X4 values come from research.
None of the pins is checked against hardware yet. Check them against your own
board before relying on them.

Two envs are not board ids. `nmtv-clock` runs the desk clock example on the `nmtv`
board, and `nerdstick-clock` runs it on `nerdstick`. Both are described in
[firmware/examples/desk-clock/README.md](../firmware/examples/desk-clock/README.md).
`native` is the host test env. `sim` and `sim-clock` render screenshots on the
host ([firmware/sim/README.md](../firmware/sim/README.md)). None of the three is
a firmware env.

## Build facts (`firmware/platformio.ini`)

| Env | PlatformIO board | Partitions and flash | Extra |
|---|---|---|---|
| `sticks3` | `esp32-s3-devkitc-1` | `default_8MB.csv`, `qio_opi`, 8 MB flash | PSRAM flag, USB CDC on boot, M5Unified, M5GFX |
| `stopwatch` | as `sticks3` | `default_16MB.csv`, 16 MB flash | extends `sticks3` |
| `cyd`, `cyd2usb`, `cydusbc`, `jc2432w328` | `esp32dev` | `min_spiffs.csv` | extends `[cyd_base]`: M5GFX; no PSRAM |
| `nmtv` | `esp32dev` | `min_spiffs.csv` | extends `[cyd_base]`; no PSRAM |
| `nerdstick` | `esp32-s3-devkitc-1` | `default_16MB.csv`, 16 MB flash | USB CDC on boot, M5GFX; no PSRAM |
| `x4` | `esp32-c3-devkitm-1` | `firmware/boards/partitions/xteink_x4.csv`, 16 MB, DIO | USB CDC on boot, M5GFX |
| `nmtv-clock` | as `nmtv` | as `nmtv` | `custom_board = nmtv`; desk clock config and sources |
| `nerdstick-clock` | as `nerdstick` | as `nerdstick` | `custom_board = nerdstick`; desk clock config and sources |

All envs share the pioarduino platform (Arduino-ESP32 3.3.x), pinned in `[env]`.
Pins are exact versions. The four CYD envs and `nmtv` extend the one `[cyd_base]`
section.

The `[env]` section sets `lib_ignore = LovyanGFX`, because M5GFX is the only lgfx
in use. `unused_libs()` in `firmware/scripts/config/boards.py`, applied by
`firmware/scripts/platformio_config.py`, keeps `firmware/lib/storage` out of
builds without `FEATURE_SD`, and `firmware/lib/epd` out of every build except the
`xteink` driver. PlatformIO's dependency finder ignores `#if`, so without these
the images would link code they do not use.

## Memory

Flash and RAM figures are not listed, because the old numbers were measured before the Bluetooth code was removed and have not been re-measured since, so `firmware/.venv/bin/pio run -d firmware -e <env>` prints the flash use for each build.

## What is verified

These statuses are copied from [TODO.md](../TODO.md). The Bluetooth and bond
observations in that file were made on the removed firmware, so they are not
repeated here. The Display Hub client has been used on the
`nerdstick` only; on every other board it is pending.

| Env | Status |
|---|---|
| `sticks3` | Compiles. One boot observed over USB serial on 2026-11-23, on an earlier build (see [TODO.md](../TODO.md#observed)). Display, buttons, WiFi and everything else pending |
| `stopwatch`, `cyd`, `cyd2usb`, `cydusbc`, `jc2432w328`, `x4` | Compiles only. Nothing has run on hardware: panel, colours, touch, buttons, SD and power are all pending |
| `nerdstick` | Compiles. On one unit (2026-12-23) the screen, colours and both buttons were seen working, and WiFi connected with dev credentials. The hub client was set up and paired from the app and passed the user's initial testing. WiFi details surviving a restart, OTA and the web installer flow are pending |
| `nerdstick-clock` | Compiles. On one unit (2026-12-23) the seven screens, both buttons, WiFi, NTP and weather were seen working, and the last screen and 12/24 h choice survived a restart. Improv and OTA are pending |
| `nmtv` | Compiles. On one unit (2026-12-21) the screen, colours, touch pad, WiFi, NTP and weather were seen working, and the default app booted. Improv, OTA and the web installer flow are pending |
| `nmtv-clock` | Compiles. On one unit (2026-12-21) the desk clock faces, colours, touch pad, WiFi, NTP and weather were seen working. The remembered last screen and 12/24 h choice, Improv and OTA are pending |
| `native` | Unit tests pass on the host |
| `sim`, `sim-clock` | Renders the real display code to PNG on the host; it says nothing about the panel |

Per-board physical checks are in [TODO.md](../TODO.md).

## Screenshots (simulated)

Host renders of the status screen, made by an earlier `firmware/scripts/sim.py`.
`sim.py` now renders the hub screens instead, so these images may not match the
current code. They show the real display code on a software canvas, with no panel colours, brightness, refresh or
touch.

| `sticks3` | `cyd2usb` | `stopwatch` | `x4` |
|---|---|---|---|
| ![sticks3](hardware/screens/sticks3-status.png) | ![cyd2usb](hardware/screens/cyd2usb-status.png) | ![stopwatch](hardware/screens/stopwatch-status.png) | ![x4](hardware/screens/x4-status.png) |

The round StopWatch draws in the inscribed square. At 466x466 the layout scale
is 1, so small text is about 8 px tall on a dense panel: legible in the PNG,
physically small. This is a known limitation.

## New board families

Only `nmtv`, `nerdstick` and one boot of `sticks3` have been seen running this
firmware. The other boards compile only. First-flash cautions come first.

### CYD (`cyd`, `cyd2usb`, `cydusbc`, `jc2432w328`)

Details: [hardware/cyd.md](hardware/cyd.md). The two buttons are the left and
right halves of the touch screen. BOOT is not a button here. `cydusbc` is a
guess at the identity of an ESP32-2432S028Rv2 board: check the model number
printed on the back. If the picture is wrong, adjust `panel.invert`,
`panel.bgr`, `rotation` and the touch `calibration` in `firmware/boards/boards.yaml`
first. These values are unverified. Only the red LED channel (pin 4, active low)
is driven. The green and blue channels (pins 16 and 17) are not, and may glow.
The 2-USB board's USB-C port reportedly will not power from a C-to-C cable: use
A-to-C. Raw touch coordinates are available through `board::touch()`.

### StopWatch (`stopwatch`)

Details: [hardware/m5-stopwatch.md](hardware/m5-stopwatch.md). The env targets
hardware v1.0 and v1.0.1, which have CST820 touch. A newer unit with a CST9217
touch chip is not detected by the pinned M5GFX 0.2.36. It needs M5GFX and
M5Unified 0.3.x, which changes rotation on every board. Some v1.0 units have a
pad labelled BAT that is really a 5 V input.

### XTEINK X4 (`x4`)

Details: [hardware/xteink-x4.md](hardware/xteink-x4.md). The row has
`installer: false`. CI builds it, but it is never packaged into the web
installer or `index.json` (see
[flashing-and-ota.md](flashing-and-ota.md#xteink-x4-no-web-installer)).

**Do not run `pio run -e x4 -t upload`**: it writes the bootloader and partition
table too. Some units are reportedly USB-locked. Before any first flash, check
the lock status, take a full 16 MB backup, then flash only the app at `0x10000`.
The commands are in the flashing guide. Never erase flash, never write the
bootloader or partition table, and never touch NVS.

Some units may carry a UC8179 controller instead of the SSD1677, and the screen
would stay blank. A mono screen refreshes slowly. The driver allows one push per
2 s, and every 20th frame is a full refresh.

### NM-TV-154 (`nmtv`, `nmtv-clock`)

Details, pins and the backup procedure: [hardware/nmtv.md](hardware/nmtv.md).
The stock firmware is licensed to the device, and flashing removes it. Take the
full 4 MB backup described there before the first flash. The board has one
capacitive touch pad on GPIO 32 and no other input. The pad is button 0. The
`nmtv` row has `installer: true`. The screen and touch were confirmed on one unit
on 2026-12-21, and the rest of the status is under
[What is verified](#what-is-verified). The web installer offers to erase flash on
a new install, so take the backup first. The panel needed `bgr: true`. The
settings are in `firmware/boards/boards.yaml`. `nmtv-clock` is the
[desk clock example](../firmware/examples/desk-clock/README.md) on this board.

### NerdMiner Stick (`nerdstick`, `nerdstick-clock`)

Details, pins and the backup procedure: [hardware/nerdstick.md](hardware/nerdstick.md).
It looks like an M5Stack Stick-S3 but has the LilyGO T-Display-S3 pinout, so the
`sticks3` build cannot work on it. A genuine T-Display-S3 is untested. Take the
full 16 MB backup before the first flash. The board has no battery. GPIO 0,
one of the two buttons, enters download mode when it is held during reset. The
row has `installer: true`. The screen and buttons were confirmed on one unit on
2026-12-23. The panel needed `bgr: true` and a `backlight.offset`.

## Add a board

1. Add a row to `firmware/boards/boards.yaml`. `firmware/scripts/config/board_schema.py`
   defines the keys and validates them strictly. Unknown keys are errors that
   name the path. Always required: `label`, `chip` (`ESP32`, `ESP32-S3` or
   `ESP32-C3`), `driver` (`m5`, `lgfx` or `xteink`), `display` (`false` or
   `{width, height, round?, mono?}`) and `battery`. Per driver:
   - `m5`: `buttons` (a count) and `m5_board` (an M5Unified enumerator such as
     `board_M5StickS3`), and a display. Optional `rotation`.
   - `lgfx`: a `panel` and a display. `button_pins` (may be `[]`) and
     `touch_pads` (ESP32 only, GPIOs 0, 2, 4, 12, 13, 14, 15, 27, 32 or 33) are
     optional. `touch_zones` needs a `touch` and a display. The panel `type` is
     `ili9341` or `st7789`. It has `width`, `height` and `backlight`
     (`{pin, active_high, offset?}`). It has optional `invert`, `bgr`,
     `rotation`, `offset_x`, `memory_width` and `power` (`{pin, active_high}`).
     It needs exactly one bus: `spi` (`sck, mosi, miso, cs, dc, rst, hz`, and
     `host` 2 or 3) or, on an ESP32-S3 only, `parallel` (`wr, rd, dc, cs, rst,
     hz` and `data`, eight different pins, D0 to D7). Where the glass is narrower
     than the controller's memory, set `offset_x` (not negative) and
     `memory_width` (at least `width + offset_x`). `touch` is one of `xpt2046`
     (`sck, mosi, miso, cs, irq, calibration`), `cst816s` (`sda, scl, rst, irq`)
     or `m5` (no keys).
   - `xteink`: a `panel` of type `ssd1677` (with `busy` and `spi`), a display,
     and `buttons: 7`. The button ladders, battery divider and power latch are
     constants in `firmware/lib/board/src/BoardXteink.cpp`, not table entries.
2. Optional keys on any row: `touch_zones`, `sd: {cs, sck?, miso?, mosi?,
   shared_spi?}` (a row with `sd` allows `FEATURE_SD`, which the config turns on
   with `sd.enabled`), `led: {pin, rgb?, active_low?}`, `rotation` (0 to 3) and
   `installer: false` (built, but left out of web manifests and `index.json`).
3. Add `[env:<id>]` to `firmware/platformio.ini` with the PlatformIO `board` and
   any partition or flash settings. Set `custom_board = <id>` when the env name
   differs from the board id. Add the env to `default_envs` too. A test checks
   that `default_envs` matches `firmware/scripts/list_envs.py`.
4. If the chip is new, extend `IMAGE_CLASSES` in `firmware/scripts/firmware_images.py`.
   Its `BOOTLOADER_OFFSETS` map gives the bootloader offset for any chip whose
   bootloader is not at `0x0`. Only the three chips above have image parsers.
5. Build it: `firmware/.venv/bin/pio run -d firmware -e <id>`. Then run
   `firmware/.venv/bin/python firmware/scripts/sim.py <id>` to see its screens,
   if it has a display. CI and the release workflow pick the env up from
   `firmware/scripts/list_envs.py`.
6. For the website: copy `firmware/.pio/sim/<id>-status.png` to
   `docs/hardware/screens/`. Without it the picker shows a text-only card. Add
   the id to a family in `web/src/content/site.ts`, with a note if it is easily
   confused with another board.
7. Optional, for a 3D model on the site: add `web/models/<id>/model.yaml`, build
   it with `npm run models <id>` in `web/`, and add
   `web/src/lib/device3d/devices/<id>.ts`. The model's `screen.pixels` must match
   the board's display. The steps, licence check and credits are in
   [hardware/3d-models.md](hardware/3d-models.md#add-a-device).
8. Record the physical checks you still owe in [TODO.md](../TODO.md).

A new `lgfx` panel type needs code in `firmware/lib/board/src/BoardLgfx.cpp`,
and its type must be added to `PANEL_TYPES` in `firmware/scripts/config/board_schema.py`. A new
controller or button scheme needs a new driver.
