# Boards

Pick the env that matches your hardware, or add a row for a new board. Facts
are split on purpose: `boards/boards.yaml` says what the hardware has,
`platformio.ini` says how to build for it. Nothing is stated twice.

## Capability table (`boards/boards.yaml`)

| Env / board id | Label | Chip | Driver | Buttons | Display | Touch | SD | Battery |
|---|---|---|---|---|---|---|---|---|
| `sticks3` | M5Stack Stick-S3 | ESP32-S3 | `m5` | 2 | 240x135 | no | no | yes |
| `stopwatch` | M5Stack StopWatch | ESP32-S3 | `m5` | 2 | 466x466 round AMOLED | M5Unified | no | yes |
| `esp32s3` | ESP32-S3 DevKitC-1 | ESP32-S3 | `gpio` | 1 on GPIO 0 (BOOT) | no | no | no | no |
| `esp32c3` | ESP32-C3 DevKitM-1 | ESP32-C3 | `gpio` | 1 on GPIO 9 (BOOT) | no | no | no | no |
| `esp32` | ESP32 DevKit (classic) | ESP32 | `gpio` | 1 on GPIO 0 (BOOT) | no | no | no | no |
| `cyd` | CYD ESP32-2432S028R | ESP32 | `lgfx` | 2 touch zones | 320x240 ILI9341 | XPT2046 | yes | no |
| `cyd2usb` | CYD 2-USB | ESP32 | `lgfx` | 2 touch zones | 320x240 ST7789 | XPT2046 | yes | no |
| `cydusbc` | CYD USB-C | ESP32 | `lgfx` | 2 touch zones | 320x240 ILI9341 | XPT2046 | yes | no |
| `jc2432w328` | Guition JC2432W328 | ESP32 | `lgfx` | 2 touch zones | 320x240 ST7789 | CST816S | yes | no |
| `x4` | XTEINK X4 | ESP32-C3 | `xteink` | 7 | 800x480 e-ink, 1-bit | no | yes | yes |
| `nmtv` | NMTech NM-TV-154 (ST7789) | ESP32 | `lgfx` | 1 touch pad on GPIO 32 | 240x240 ST7789 | touch pad | no | no |
| `nerdstick` | NerdMiner Stick (T-Display-S3 pinout) | ESP32-S3 | `lgfx` | 2 on GPIO 0 and 14 | 320x170 ST7789, 8-bit parallel | no | no | no |

The default `config.yaml` binds only the first two buttons of any board. The
X4's seven buttons are, in order, Confirm, Back, Left, Right, Up, Down, Power. GPIO buttons are read
active-low with the internal pull-up. An RGB LED is driven with `rgbLedWrite`;
a plain LED with `digitalWrite`. Pin assignments are copied from the boards'
standard layouts or from the research in `docs/hardware/` and are not verified
against hardware; check them against your own board before relying on them.

`sticks3-macro` is a second env on the `sticks3` board that builds the
[macro clicker example](../examples/macro-clicker/README.md). `nmtv-clock` is
a second env on the `nmtv` board, and `nerdstick-clock` one on the `nerdstick`
board, both building the
[desk clock example](../examples/desk-clock/README.md). `native` is the
host test env; `sim` and `sim-clock` render screenshots on the host (see
[../sim/README.md](../sim/README.md)). None of the three is a firmware env.

## Build facts (`platformio.ini`)

| Env | PlatformIO board | Partitions and memory | Extra |
|---|---|---|---|
| `sticks3` | `esp32-s3-devkitc-1` | `default_8MB.csv`, `qio_opi`, 8 MB flash | PSRAM, USB CDC on boot, M5Unified, M5GFX |
| `stopwatch` | as `sticks3` | `default_16MB.csv`, 16 MB flash | extends `sticks3` |
| `esp32s3` | `esp32-s3-devkitc-1` | board default | none |
| `esp32c3` | `esp32-c3-devkitm-1` | board default | none |
| `esp32` | `esp32dev` | board default | none |
| `cyd`, `cyd2usb`, `cydusbc`, `jc2432w328` | `esp32dev` | `min_spiffs.csv` (1,966,080-byte app slot) | M5GFX; no PSRAM |
| `x4` | `esp32-c3-devkitm-1` | `boards/partitions/xteink_x4.csv`, 16 MB, DIO | USB CDC on boot, M5GFX |
| `nmtv` | `esp32dev` | `min_spiffs.csv` (two 1.9 MB OTA slots), 4 MB flash | `cyd_base`; M5GFX; no PSRAM |
| `nerdstick` | `esp32-s3-devkitc-1` | `default_16MB.csv`, 16 MB flash | USB CDC on boot, M5GFX; no PSRAM |
| `nmtv-clock` | as `nmtv` | as `nmtv` | custom config and sources from `examples/desk-clock` |
| `nerdstick-clock` | as `nerdstick` | as `nerdstick` | as `nmtv-clock`; keeps the USB CDC flags |

All envs share the pioarduino platform (Arduino-ESP32 3.3.x) and
NimBLE-Arduino from `[env]`. Pins are exact versions. The four CYD envs extend
one `[cyd_base]` section.

PlatformIO's dependency finder ignores `#if`, so it would link every library
that a source file merely includes. Two things stop that: `[env] lib_ignore =
LovyanGFX` (M5GFX is the only lgfx in use), and `unused_libs()` in
`scripts/config/boards.py`, applied by `scripts/platformio_config.py`, which
keeps `lib/storage` out of builds without `FEATURE_SD` and `lib/epd` out of
every build except the `xteink` driver. Without this the images grow by tens of
kilobytes.

## Memory

Compile-only measurements, one set: `pio run -e <env>` on branch
`feature/more-boards`, December 2026, with no `secrets.yaml` (OTA off), the
default `config.yaml` (BLE HID on, WiFi on, display on where the board has
one, SD off). These show headroom, not behavior, and they move with every
dependency, source or config change.

| Env | Flash (app partition) | `firmware.bin` |
|---|---|---|
| `sticks3` | 41.1% of 3,342,336 bytes | not recorded |
| `stopwatch` | 21.2% of 6,553,600 bytes | 1,422,592 bytes |
| `esp32s3` | about 35% of 3,342,336 bytes | not recorded |
| `esp32c3` | 94.7% of 1,310,720 bytes | 1,273,088 bytes |
| `esp32` | 91.1% of 1,310,720 bytes | not recorded |
| `cyd`, `cyd2usb`, `cydusbc` | 66.2% of 1,966,080 bytes | 1,319,856 bytes (`cyd2usb`) |
| `jc2432w328` | about 67% of 1,966,080 bytes | not recorded |
| `x4` | 20.1% of 6,553,600 bytes | 1,358,416 bytes |

With `sd.enabled: true` the `cyd2usb` image is 1,379,184 bytes and the `x4`
image 1,422,624 bytes. RAM was not re-measured for the new boards.

The C3 and classic ESP32 apps use the default two-app layout and have little
room. The `Flash:` line undercounts the image: the `esp32c3` `firmware.bin` is
1,273,088 bytes, 97.1% of its partition, with OTA off. An earlier build with a
temporary `secrets.yaml` (OTA and dev WiFi credentials on) produced a
1,317,440-byte image, larger than the 1,310,720-byte app partition: with the
default config, OTA does not fit on the C3 (the packager also rejects an
oversized image). Before adding code, check the `Flash:` line and the
`firmware.bin` size; drop modules in `config.yaml` (for example
`ble.enabled: false`) if you run out, and rebuild with OTA only when you need
it. Release and CI builds ship with OTA off.

Display canvas depth is chosen at run time: 1-bit on mono screens, 16-bit with
PSRAM, and without PSRAM 16-bit up to 72 KB, else 8-bit RGB332. The CYDs
therefore draw from a 76.8 KB 8-bit canvas. Whether that allocation succeeds
next to BLE and WiFi on a classic ESP32 is unknown until it runs on hardware.

## What is verified

| Env | Status |
|---|---|
| `sticks3` | Compiles. One boot observed over USB serial (see [../TODO.md](../TODO.md#observed)); display, pairing, typing, buttons and everything else pending |
| `esp32s3`, `esp32c3`, `esp32` | Compiles. No hardware behavior has been observed |
| `stopwatch`, `cyd`, `cyd2usb`, `cydusbc`, `jc2432w328`, `x4` | Compiles only. Nothing has run on hardware: panel, colours, touch, buttons, SD and power are all pending |
| `nerdstick` | Compiles. On one unit (2026-12-23) the screen, colours, both buttons, Bluetooth pairing, the hold-at-boot bond reset and WiFi were seen working; typing, Improv, OTA and the web installer flow are pending |
| `nerdstick-clock` | Compiles. On one unit (2026-12-23) the seven screens, both buttons, WiFi, NTP, weather and the remembered settings were seen working; Improv and OTA are pending |
| `nmtv`, `nmtv-clock` | Compiles. On one unit (2026-12-21) the screen, colours, touch pad, WiFi, NTP and weather were seen working and the default app booted; Bluetooth, Improv, OTA and the web installer flow are pending |
| `native` | Unit tests pass on the host |
| `sim`, `sim-clock` | Renders the real display code to PNG on the host; it says nothing about the panel |

Per-board physical checks are in [../TODO.md](../TODO.md).

## Screenshots (simulated)

Host renders of the status screen from `scripts/sim.py`: the real display code
on a software canvas, with no panel colours, brightness, refresh or touch.

| `sticks3` | `cyd2usb` | `stopwatch` | `x4` |
|---|---|---|---|
| ![sticks3](hardware/screens/sticks3-status.png) | ![cyd2usb](hardware/screens/cyd2usb-status.png) | ![stopwatch](hardware/screens/stopwatch-status.png) | ![x4](hardware/screens/x4-status.png) |

The round StopWatch draws in the inscribed square. At 466x466 the layout scale
is 1, so small text is about 8 px tall on a dense panel: legible in the PNG,
physically small. This is a known limitation.

## One-button boards

The default `config.yaml` defines two buttons. On a 1-button board the second
entry is dropped with a build warning, and the first button is the only input.
On 1-button boards, and on boards whose buttons cannot be pressed together
(CYD touch zones, the X4's button ladders), the hold-at-boot to clear Bluetooth
bonds is button 0 alone for 5 s instead of both buttons for 3 s ([getting-started.md](getting-started.md#4-use-the-default-app)).
`display:` is accepted everywhere and ignored on boards without a display.

## New board families

All of these compile; only the NM-TV-154 and the NerdMiner Stick have
been seen running this firmware. First-flash cautions come first.

### CYD (`cyd`, `cyd2usb`, `cydusbc`, `jc2432w328`)

Details: [hardware/cyd.md](hardware/cyd.md). The two buttons are the left and
right halves of the touch screen (BOOT is not a button). `cydusbc` is a guess at
the identity of an ESP32-2432S028Rv2 board: check the model number printed on
the back. If the picture is wrong, adjust `panel.invert`, `panel.bgr`,
`rotation` and the touch `calibration` in `boards/boards.yaml` first. Only the
red LED channel (pin 4, active low) is driven; the green and blue channels
(pins 16, 17) are not and may glow. The 2-USB board's USB-C port reportedly
will not power from a C-to-C cable: use A-to-C. Raw touch coordinates are
available through `board::touch()`.

### StopWatch (`stopwatch`)

Details: [hardware/m5-stopwatch.md](hardware/m5-stopwatch.md). The env targets
hardware v1.0 and v1.0.1 (CST820 touch). A newer unit with a CST9217 touch chip
is not detected by the pinned M5GFX 0.2.36; it needs M5GFX and M5Unified 0.3.x,
which changes rotation on every board. BLE is not listed on M5Stack's spec
sheet and is unconfirmed. Some v1.0 units have a pad labelled BAT that is
really a 5 V input.

### XTEINK X4 (`x4`)

Details: [hardware/xteink-x4.md](hardware/xteink-x4.md). The row has
`installer: false`: CI builds it but it is never packaged into the web
installer or `index.json` (see
[flashing-and-ota.md](flashing-and-ota.md#xteink-x4-no-web-installer)).
**Do not run `pio run -e x4 -t upload`**: it writes the bootloader and
partition table too. Some units are reportedly USB-locked. Before any first
flash: check the lock status, take a full 16 MB backup, then flash only the app
at `0x10000` (commands in the flashing guide). Never erase flash, never write
the bootloader or partition table, never touch NVS. Some units may carry a
UC8179 controller instead of the SSD1677; the display would stay blank. A
mono screen refreshes slowly: pushes are limited to one per 2 s, the splash is
one frame and every 20th frame is a full refresh.

### NM-TV-154 (`nmtv`, `nmtv-clock`)

Details, pins and the backup procedure: [hardware/nmtv.md](hardware/nmtv.md).
The stock firmware is licensed to the device, and flashing removes it: take the
full 4 MB backup described there before the first flash. The board has one
capacitive touch pad on GPIO 32 and no other input, so it uses the 1-button
rules above: the pad is button 0, and holding it for 5 s at boot clears
bonds. The `nmtv` row has `installer: true`: the screen and touch were
confirmed on one unit on 2026-12-21, but Bluetooth, Improv and OTA were not
checked. The web installer erases flash on a new install, so take the backup
first. The panel needed `bgr: true`; the settings are in
`boards/boards.yaml`. `nmtv-clock` is the board-agnostic
[desk clock example](../examples/desk-clock/README.md).

### NerdMiner Stick (`nerdstick`, `nerdstick-clock`)

Details, pins and the backup procedure:
[hardware/nerdstick.md](hardware/nerdstick.md). It looks like an M5Stack
Stick-S3 but has the LilyGO T-Display-S3 pinout, so the `sticks3` build cannot
work on it; a genuine T-Display-S3 is untested. Take the full 16 MB backup
before the first flash. It has no battery, and GPIO 0 (one of the two buttons)
held during reset enters download mode. The row has `installer: true`: the
screen and buttons were confirmed on one unit on 2026-12-23. The panel needed
`bgr: true` and a `backlight.offset`.

## Add a board

1. Add a row to `boards/boards.yaml`; `scripts/config/board_schema.py` defines
   and strictly validates the keys (unknown keys are errors naming the path).
   Always required: `label`, `chip` (`ESP32`, `ESP32-S3` or `ESP32-C3`; the
   packager has image parsers for these only), `driver`, `display` (`false` or
   `{width, height, round?, mono?}`) and `battery`. Per driver:
   - `gpio`: `button_pins`; optional `led: {pin, rgb, active_low}`.
   - `m5`: `buttons` and `m5_board` (an M5Unified board enumerator such as
     `board_M5StickS3`); optional `rotation`.
   - `lgfx`: `panel` and a display, plus `button_pins` (may be `[]`),
     `touch_zones` and `touch`. On an ESP32, `touch_pads` lists capacitive
     touch GPIOs read with `touchRead`; each pad is one button, after
     `button_pins` (the allowed GPIOs are in `scripts/config/board_schema.py`). `panel` holds `type`, `invert`, `bgr`,
     `rotation`, `width`, `height`, `backlight: {pin, active_high, offset?}`, optional
     `power: {pin, active_high}` and exactly one bus: `spi: {sck, mosi, miso,
     cs, dc, rst, hz, host}` (`host` 2 or 3) or, on an ESP32-S3 only,
     `parallel: {data, wr, rd, dc, cs, rst, hz}` (`data` is 8 different pins,
     D0 to D7). Where the glass is narrower than the controller's memory, set
     `offset_x` (not negative) and `memory_width` (at least `width +
     offset_x`). `touch` is one of
     `xpt2046` (`sck, mosi, miso, cs, irq, calibration`), `cst816s` (`sda, scl,
     rst, irq`) or `m5` (no keys).
   - `xteink`: `panel` (with `busy`), a display and `buttons`. The button
     ladders, battery divider and power latch are named constants in
     `lib/board/src/BoardXteink.cpp`, not table entries.
2. Optional keys on any row: `touch_zones` (extra buttons made of equal-width
   screen strips; needs `touch` and a display), `sd: {cs, sck?, miso?, mosi?,
   shared_spi?}` (enables `FEATURE_SD` when `sd.enabled` is true), and
   `installer: false` (built but left out of web manifests and `index.json`).
3. Add `[env:<id>]` to `platformio.ini` with the PlatformIO `board` and any
   partition, memory or flash settings. Use `custom_board = <id>` when the env
   name differs from the board id. Add it to `default_envs` too (a test keeps
   that in step with `scripts/list_envs.py`).
4. If the chip is new, extend `IMAGE_CLASSES` in `scripts/firmware_images.py`,
   and `BOOTLOADER_OFFSETS` if its bootloader is not at `0x0`.
5. Build it: `.venv/bin/pio run -e <id>`, then `.venv/bin/python
   scripts/sim.py <id>` to see its screens if it has a display. CI and the
   release workflow pick the env up from `scripts/list_envs.py`.
6. For the website: copy `.pio/sim/<id>-status.png` to `docs/hardware/screens/`
   (without it the picker shows a text-only card), and add the id to a family,
   plus a note if it is easily confused with another board, in
   `web/src/content/site.ts`.
7. Optional, for a 3D model on the site: add `web/models/<id>/model.yaml`, build
   it with `npm run models <id>` in `web/`, and add `web/src/lib/device3d/devices/<id>.ts`.
   The model's `screen.pixels` must match the board's display. Steps, licence
   check and credits: [hardware/3d-models.md](hardware/3d-models.md#add-a-device).
8. Use [../TODO.md](../TODO.md) to record the physical checks you still owe.

A new `lgfx` panel type may need a panel class in `lib/board/src/` (see
`Panel_ILI9341.h`); a new controller or button scheme needs a new driver.
