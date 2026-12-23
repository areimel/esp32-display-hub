# NerdMiner Stick board support: design

Approved 2026-12-23.

## Context

You want the template to support the cheap "NerdMiner" stick on your desk the way it supports the other boards: a
board row, a build env, docs, a site entry and a hardware-checked result. The scan shows that it only *looks* like an
M5 Stick-S3. Electrically it matches the **LilyGO T-Display-S3**, so the `sticks3` build cannot work on it, and the
display driver needs one new capability: an 8-bit parallel bus.

### What the scan found (2026-12-23, read-only)

| Item | Value | Source |
|---|---|---|
| Chip | ESP32-S3 (QFN56) rev 0.2, 2 cores, 240 MHz, WiFi + BLE 5 | esptool |
| Flash | 16 MB quad (0xEF/0x4018), 3.3 V | esptool |
| PSRAM | none embedded; an external chip is not ruled out | esptool; probe will check |
| USB | native USB-Serial/JTAG, 303a:1001 | lsusb |
| Security | secure boot and flash encryption off | esptool |
| Installed firmware | your `claude-desktop-buddy` S3 build (Arduino 2.x), not NerdMiner | boot log, strings |
| Display | ST7789 170x320, 8-bit parallel: D0-D7 = 39,40,41,42,45,46,47,48; WR 8, RD 9, DC 7, CS 6, RST 5 | pins from the installed code; you confirm the picture is correct |
| Backlight / panel power | GPIO 38 / GPIO 15, both active high | installed code |
| Buttons | GPIO 0 (A, also BOOT) and GPIO 14 (B) | installed code; which is top or bottom is to be checked |
| Battery | none: it dies when unplugged | you |
| Unknown | what the power button does, I2C devices, touch, LED, SD | probe |

Panel size and offsets (170x320, x offset 35) are the T-Display-S3's published values, not read from the device.

## Approaches

- **A. Add a parallel bus to the `lgfx` driver (chosen).** M5GFX 0.2.36 already ships `lgfx::Bus_Parallel8` for the S3.
  Buttons, backlight and panel power reuse existing code. Any T-Display-S3-style board can then be a table row.
- **B. The `m5` driver, as `sticks3` does.** Ruled out: M5Unified expects the Stick-S3's power chip and SPI panel.
- **C. A new driver file.** Works, but copies the backlight, button and screen code from `BoardLgfx.cpp`.

## Decisions

Yours: leave the template firmware on the stick at the end; back up first.
My calls, correct any of them:

- Board and env id `nerdstick`, label `NerdMiner Stick (T-Display-S3 pinout)`.
- Board support only: no new example app and no 3D model.
- `battery: false`. The power button is documented, not used as an input, unless the probe shows it is a readable GPIO.
- `installer: false` until you confirm screen and buttons, then `true` in the last commit, as was done for `nmtv`.
- Landscape, like `sticks3`; rotation 1 or 3, whichever is upright with the buttons where you expect them.

## Steps

Medium: 4 to 5 commits on the current `feat/new-device-s3-stick`, tagged with the session slug. No pushing without a yes.

**0. Backup (starts first, runs while the code is written, about 2 minutes).**
Re-identify the port by its MAC, then `read-flash 0 0x1000000` to `~/device-backups/nerdstick/nerdstick_buddy_full.bin`
(16,777,216 bytes) and write `SHA256SUMS`. It holds saved settings, so it stays outside the repo. **No writes to the
device until the size and `esptool verify-flash` pass.**

**1. Design doc.** `docs/superpowers/specs/2026-12-23-nerdminer-stick-design.md`, from this plan.

**2. Parallel panels in the `lgfx` driver, with the board row and env.** Tests first.
- `scripts/config/board_schema.py`: `panel.spi` becomes optional; new `panel.parallel: {data, wr, rd, dc, cs, rst, hz}`,
  where `data` is exactly 8 unique pins. `lgfx` needs exactly one of the two, `parallel` needs chip `ESP32-S3`, and
  `xteink` still needs `spi`. New optional `panel.offset_x` and `panel.memory_width`.
- `scripts/config/boards.py`: emit `BOARD_PANEL_PARALLEL`, the `BOARD_PANEL_PARALLEL_*` pins and the data-pin list, with
  defaults for the offset and memory width so existing boards behave exactly as before.
- `lib/board/src/BoardLgfx.cpp` (233 lines, limit 300): choose `Bus_Parallel8` or `Bus_SPI` with `#if`; apply the offset.
- `boards/boards.yaml`: the row above, `button_pins: [0, 14]`, `power: {pin: 15}`, `display: {width: 320, height: 170}`.
- `platformio.ini`: `[env:nerdstick]` on `esp32-s3-devkitc-1`, `default_16MB.csv`, 16 MB, USB CDC flags, M5GFX, no PSRAM
  flags (the canvas then falls back to 8-bit colour by itself). Add it to `default_envs`.
- `scripts/tests/test_boards.py`: valid row; wrong pin count, duplicates, both or neither bus, wrong chip.

**3. Hardware probe and bring-up.**
- A throwaway probe sketch in the scratchpad, never committed: I2C scan (17/18, 43/44), GPIO 4 voltage, PSRAM check with
  the `qio_opi` build, and a log of input changes while you press each button, including power.
- Flash `nerdstick` with a normal upload, after re-checking port, chip and flash size. This replaces the bootloader and
  partition table; the backup reverses it.
- I read the serial log (boot, label, `2 buttons`, BLE advertising, WiFi, Improv). You check: upright and uncropped
  picture, colours, each button, hold-both-at-boot for 3 s, and pairing plus one typed combo if you want it covered.
- Fix `invert`, `bgr`, offset, rotation or button order from what you see.

**4. Docs and site.**
- New `docs/hardware/nerdstick.md` on the model of `docs/hardware/nmtv.md`: identification, hardware, pins, backup and
  restore, unverified items. It warns that it looks like a Stick-S3 but needs a different build.
- Update `docs/boards.md`, `README.md`, `AGENTS.md` (env list, hardware claims), `TODO.md` (observations with date and build).
- `web/src/content/site.ts`: family, `boardNotes`, `observed`; correct `hardwareNote` where it is out of date.
- `docs/hardware/screens/nerdstick-status.png` from `scripts/sim.py nerdstick`.

**5. Installer on**, only after you confirm the screen and buttons: `installer: true`, its test, and the matching docs.

## Team

Small, but only 2 subagents, below the usual 3 to 5, because the code is one tightly linked change and there is one device.

| # | Model | Assignment | Owns |
|---|---|---|---|
| 1 | Sonnet | Docs and site copy (step 4), while I do bring-up | docs, README, AGENTS, TODO, `site.ts` |
| 2 | Sonnet | Fresh review of the finished diff, given the code and not my conclusions | nothing (read-only) |

I do the driver, schema, everything that touches the device, and the final checks myself.

## Verification

Every normal check still runs; independent ones run side by side, with builds limited to what the machine can hold.

- `pio test -e native`, `python -m unittest discover -s scripts/tests -v`, and
  `scripts/sim.py --check-baseline` (the `sticks3` PNGs must stay byte-identical).
- Build **all** envs from `scripts/list_envs.py`, since the shared schema and driver change. The packaging tests run after.
- In `web/`: `npm run check`, `npm test`, `npm run build`.
- On the stick: serial log plus your visual checks. Anything not observed is recorded as pending in `TODO.md`.

## Risks

- GPIO 0 is both button A and BOOT: holding it during reset enters download mode. The boot-hold code already allows for this.
- `secrets.yaml` exists locally, so the test build may contain your WiFi and OTA credentials. That build is only for your
  stick and is not packaged or published.
- The S3 buddy source is not on your GitHub. The backup restores the binary, but push the source from the Windows machine
  if you still have it.
