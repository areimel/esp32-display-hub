# M5Stack StopWatch (round AMOLED) and round-display notes

Research date 2026-12-17. Sources: M5Stack docs page, the pinned library sources in
`firmware/.pio/libdeps/sticks3/`, and GitHub release notes (URLs at the end). Everything here is
documentation or source reading only; see "Not verified on hardware".

## Identification

| Item | Value |
|---|---|
| Product name | M5Stack **StopWatch** (docs title "StopWatch"; "Stopwatch Dev Kit (ESP32-S3)" at retailers) |
| SKU | **C152** |
| Released | v1.0 2026-05-22; sticker fix 2026-08-10; v1.0.1 2026-08-27 |
| Hardware revisions | v1.0 / v1.0.1 (CST820B touch). A later "V1.1" with a CST9217 touch controller is mentioned in M5GFX 0.3.0/0.3.1 notes |
| v1.0 sticker warning | On some v1.0 units the rear pad labelled `BAT` is really **5V IN**. Never connect a battery there. v1.0.1 marks it `*BAT` and it is a real battery pin |
| M5Unified board | `m5::board_t::board_M5StopWatch` = **30** (name string "M5StopWatch") |
| Size / weight | 52.0 x 52.0 x 15.5 mm, 39 g |

## Hardware summary

| Block | Detail |
|---|---|
| MCU | ESP32-S3R8, dual-core LX7 at 240 MHz |
| Flash / PSRAM | 16 MB flash, 8 MB **octal** PSRAM (build with `qio_opi`) |
| Wireless | 2.4 GHz Wi-Fi. M5Stack's spec sheet does not list BLE; the ESP32-S3 silicon has it, but treat BLE as unconfirmed |
| Display | 1.75" round AMOLED, **CO5300** controller, **QSPI**, nominal 466 x 466 (see Display notes) |
| Touch | **CST820B** (I2C 0x15) on v1.0/v1.0.1; CST9217 (I2C 0x5A) on newer units |
| Buttons | KEYA (yellow) GPIO2, KEYB (blue) GPIO1, plus a power button wired to the M5PM1 |
| Vibration | Motor driven by PWM from the M5IOE1 expander (PYG9) |
| IMU | BMI270 (I2C 0x68) |
| RTC | RX8130CE (I2C 0x32); VBAT is a 10 uF capacitor, so very short backup only |
| Audio | ES8311 codec (I2C 0x18), MEMS mic, AW8737A amp, 1 W 8 ohm speaker |
| Power management | **M5PM1** PMIC plus **M5IOE1** (I2C 0x4F) IO expander |
| Battery | 450 mAh LiPo built in. Charge current 185 mA default, 425 mA by driving PM1 GPIO3 low |
| USB | USB-C, native USB Serial/JTAG |
| Expansion | HY2.0-4P PORT.A (G10 / G11); rear 2.54 mm 7P + 6P bus; lanyard hole; rear magnets |
| Encoder / bezel | None. Input is touch, two keys and the power key |
| NFC / LED | No NFC. A green status LED blinks in download mode |

## Pin map (from the M5Stack pin map; the I2C bus is shared)

| Function | GPIO |
|---|---|
| Shared system I2C (touch, IMU, RTC, codec ctrl, PM1, IOE1) | SDA **47**, SCL **48** |
| AMOLED QSPI | CS 39, SCK 40, D0 41, D1 42, D2 46, D3 45, TE 38 |
| Touch interrupt | 13 |
| Buttons | KEYA 2, KEYB 1 |
| Audio I2S | MCLK 18, BCLK 17, LRCK/WS 15, speaker data in (DSDIN) 21, mic data out (ASDOUT) 16 |
| PORT.A (Grove) | G10, G11 (M5Unified lists these as external I2C) |
| PM1-to-S3 interrupt | G12 |
| Rear bus | G3, G4, G5, G6, G7, G8, G9, G0 (BOOT); pins 3 and 5 are `MUX_IO_1/2` |

Note on GPIO46: it is QSPI D2 on this board, **not** a power-hold pin as on Dial/Capsule/DinMeter.
Do not drive it as a hold output.

### M5IOE1 expander pins (I2C 0x4F)

| Pin | Use |
|---|---|
| PYG1 | MUX_CTR: rear MUX_IO_1/2 as UART (low, default) or USB (high) |
| PYG3 | Audio power (ES8311 and mic) |
| PYG4 | Touch reset |
| PYG5 | AMOLED reset |
| PYG8 | AMOLED power (L3B_EN) |
| PYG9 | Vibration motor PWM |
| PYG10 | Speaker amp enable |

### M5PM1 pins

| Pin | Use |
|---|---|
| PMG0 | RTC and IMU interrupt wake |
| PMG1 | Interrupt line to ESP32-S3 (G12) |
| PMG2 | Charge status (low = charging) |
| PMG3 | Charge current select |
| PMG4 | External power wake |
| EN lines | 3V3 DCDC / LDO and 5V boost enables (PM_EXT_5V_EN feeds Grove 5V) |

## Power and USB behaviour

| Topic | Detail |
|---|---|
| Power on / reset | Single click of the power button |
| Power off | Double click of the power button |
| Power-hold GPIO | None. Power is held by the M5PM1, not by an ESP32 pin |
| Download mode | Connect USB-C, hold the power button until the green LED blinks, release |
| Console | Native USB CDC. M5Stack builds with `ARDUINO_USB_CDC_ON_BOOT=1` and `ARDUINO_USB_MODE=1` |
| Rear bus UART | G43/G44 UART0 by default; USB on the rear pads only if PYG1 is driven high |

## M5Stack's recommended PlatformIO setup

Verbatim intent of the docs env (platform `espressif32 @ 6.12.0`, board `esp32s3box`):

| Setting | Value |
|---|---|
| `board` | `esp32s3box` (generic ESP32-S3 with 16 MB flash is equivalent) |
| `board_build.partitions` | `default_16MB.csv` |
| `board_upload.flash_size` / `maximum_size` | `16MB` / `16777216` |
| `board_build.arduino.memory_type` | `qio_opi` |
| build flags | `-DESP32S3 -DBOARD_HAS_PSRAM -DARDUINO_USB_CDC_ON_BOOT=1 -DARDUINO_USB_MODE=1 -DCORE_DEBUG_LEVEL=5` |
| libs | M5Unified, M5GFX, M5PM1, M5IOE1 (M5PM1/M5IOE1 are separate M5Stack libraries; M5Unified bundles its own classes and does not need them for basic use) |

Equivalent for this repo's pioarduino platform (suggested, not yet built): `board = esp32-s3-devkitc-1`,
`board_build.arduino.partitions = default_16MB.csv` (the file exists in the Arduino-ESP32 package),
`board_build.arduino.memory_type = qio_opi`, `board_upload.flash_size = 16MB`, plus
`-DBOARD_HAS_PSRAM -DARDUINO_USB_CDC_ON_BOOT=1 -DARDUINO_USB_MODE=1`. Keep `CORE_DEBUG_LEVEL` out of the default build flags, which do not set it.
M5GFX warns at boot if OPI PSRAM is off: without it the CO5300 draws without a frame buffer and can render wrongly
at odd origins. So PSRAM is effectively required for correct output.

## Pinned library support (checked in local source)

Pins in `firmware/platformio.ini`: M5Unified 0.2.29, M5GFX 0.2.36.

| Question | Answer |
|---|---|
| Is `board_M5StopWatch` in the pinned libs? | **Yes.** `boards.hpp` (value 30), `M5GFX.cpp` autodetect, `M5Unified.inl`, `Power_Class.inl`, `RTC_Class.inl` all handle it |
| First releases with support | M5GFX **0.2.21** (2026-05-15, "StackChan / StopWatch / PaperMono"), M5Unified **0.2.16** (2026-05-27) |
| StopWatch fixes between 0.2.16 and the pins | M5Unified 0.2.22 (ES8311 capture after power-on reset, gain rework), 0.2.25 (`Display.init()` before `M5.begin()` showed wrong colours; GPIO46 hold now skipped), 0.2.28 (RX8130 backup charging only on boards with a chargeable VBAT, StopWatch included). All are inside the pins |
| Newer than the pins | M5GFX 0.3.0 adds the CST9217 touch driver (new hardware) and "confirm by own device" detection; 0.3.1 fixes USB data lines on that revision (G1 routing) |
| Risk of the pins | A unit with the **CST9217** touch controller is not recognised by 0.2.36 (autodetect looks for CST820 at 0x15 and expects no NFC), so `getBoard()` would not report StopWatch. Check the owner's sticker/version first |
| Risk of moving to 0.3.x | M5Unified 0.3.0 must be paired with M5GFX 0.3.0, rebuilt together; **rotation 0 becomes upright on every board and absolute `setRotation(n)` values shift by one** on many boards, which affects `board::begin()` (`setRotation(1)` for the Stick-S3). Do not bump without building every env (AGENTS.md) |
| Library dir note | `firmware/.pio/libdeps/sticks3/` holds both `M5GFX` (0.3.0, pulled by M5Unified's `>=0.2.35`) and `M5GFX@0.2.36`. The build links `M5GFX@0.2.36` (`firmware/.pio/build/sticks3/lib60d`), so the pin is honoured; the 0.3.0 copy is unused |

### What the pinned autodetect does (M5GFX 0.2.36)

| Step | Detail |
|---|---|
| Probe | I2C on SDA 47 / SCL 48 for 0x32, 0x68, 0x15, 0x50; StopWatch = RX8130 + BMI270 + CST820, no NFC (PaperMono = NFC, no CST820) |
| Confirm | M5PM1 and M5IOE1 must both answer |
| Panel | `Panel_StopWatch` over CO5300: memory 480x480, **panel_width/height 468, offset_x 6**, QSPI at 80 MHz write, optional PSRAM frame buffer |
| Touch | `Touch_CST816S` driver on I2C port 1, INT 13, range 0..233 on both axes (the touch grid is smaller than the panel and is scaled by M5GFX) |
| Backlight | Brightness through `Panel_CO5300` command 0x51 (AMOLED, no PWM pin) |

## M5Unified behaviour for this board

| Question | Answer (from source) |
|---|---|
| Buttons | `M5.BtnA` = GPIO2 (KEYA, yellow), `M5.BtnB` = GPIO1 (KEYB, blue). `use_rawstate_bits = 0b00011`, so BtnC does not exist |
| Power key | `M5.BtnPWR` is fed by `M5.Power.getKeyState()` through the M5PM1 when `cfg.pmic_button` is true (the default). Click/hold only; long hold may power the unit down |
| Touch | `M5.Touch` / `M5.Display.getTouch()` works through the panel's touch config. Raw coordinates are in display pixels after M5GFX scaling |
| Battery level | `M5.Power.getBatteryLevel()` uses the generic M5PM1 path (battery voltage to percent). Expected to work; negative means read error. Pending hardware |
| Charging | `M5.Power.isCharging()` reads PM1 GPIO2 (low = charging). `setChargeCurrent()` is board-specific, check before use |
| External 5V | `M5.Power.setExtOutput()` maps to `M5pm1.setExtOutput()` (Grove 5V) |
| Vibration | `M5.Power.setVibration(level)` drives IOE1 PWM1 (2 kHz) on IO9 |
| RTC / IMU | `M5.Rtc` uses RX8130 (backup charging on); `M5.Imu` autodetects the BMI270 on the shared I2C bus |
| Speaker / mic | I2S0 speaker and I2S1 mic via ES8311, pins as in the table above, 44.1 kHz stereo |
| External I2C | Grove/PORT.A pins G10/G11 (the `{ board_M5StopWatch, 48,47, 11,10 }` row in `M5Unified.inl`: in-bus SCL 48/SDA 47, external SCL 11/SDA 10; the doc lists the Grove pins as G10/G11 without naming SCL/SDA) |
| Board id | `M5.getBoard()` returns `board_M5StopWatch` (30) |

## M5Dial (comparable round device, brief)

| Item | Detail |
|---|---|
| Product / SKU | M5Stack Dial (docs `core/M5Dial`). Board id `board_M5Dial` = 12 |
| MCU | Stamp-S3 (ESP32-S3FN8, 8 MB flash, **no PSRAM**), 2.4 GHz Wi-Fi, native USB |
| Display | 1.28" round TFT **GC9A01**, 240 x 240, SPI: MOSI 5, SCK 6, DC(RS) 4, CS 7, RST 8, BL 9 |
| Touch | FT3267 (FT5x06 family), I2C 0x38, SDA 11, SCL 12, INT 14 |
| Encoder | Rotary, 64 pulses per revolution (16 detents), A = G41, B = G40; read with a library, not M5Unified buttons |
| Buttons | `BtnA` = GPIO42 (screen press), `BtnB` = GPIO0 (G0 on Stamp-S3). Wake button for battery use |
| RTC | BM8563, 0x51 |
| RFID | WS1850S, 0x28 (RST G8, IRQ G10) |
| Buzzer | G3 |
| Power | USB-C 5 V, 6 to 36 V terminal, battery connector with charge circuit. **Power hold = GPIO46 high** (drive it early or the battery-powered unit sleeps) |
| Grove | PORT.A G13/G15, PORT.B G2/G1 |
| Battery level | No fuel gauge: `getBatteryLevel()` is not meaningful |

## Board-agnostic "round display" layout needs

A circle of diameter D has no rectangular safe area; a layout driver should know these per board:

| Field | StopWatch | M5Dial | Generic GC9A01 |
|---|---|---|---|
| Panel width x height | 466 x 466 (M5GFX configures 468 with offset 6; read `Display.width()`) | 240 x 240 | 240 x 240 |
| Round diameter D | 466 px (use `min(width, height)`) | 240 px | 240 px |
| Display kind | AMOLED (true black, no backlight cost for black) | LCD | LCD |
| Centre | (W/2, H/2) | (120,120) | (120,120) |

Derived values (compute at runtime from D, do not store them):

| Quantity | Formula | StopWatch | M5Dial |
|---|---|---|---|
| Largest inscribed square, side | `floor(D / sqrt(2))` | 329 | 169 |
| Inscribed square inset from each panel edge | `(D - side) / 2` | 68 | 35 |
| Any w x h rectangle fits if | `(w/2)^2 + (h/2)^2 <= (D/2)^2` | | |
| Usable width at vertical offset `dy` from centre | `2 * sqrt((D/2)^2 - dy^2)` | | |
| Ring or arc UI | radius `D/2 - margin - stroke/2`, margin about 4% of D | | |
| Keep text inside | choose margin so all four corners pass the fit test | | |

Design rules for the display module: centre-anchored coordinates, a `safeRect()` helper plus a `fitsCircle(x, y, w, h)` check,
no content in the corners, optional bezel margin (AMOLED edges can be clipped by the glass). A status view for a
240x135 stick cannot be reused unchanged; it needs a layout variant selected by `Display` shape (`round` flag) and
`D`, not by board name. Note M5GFX 0.3.x changes rotation semantics, so round layouts should avoid absolute rotation.

## Not verified on hardware

Everything above is from documentation and source reading. Pending physical checks (record in `TODO.md`):

| Item | Why it matters |
|---|---|
| Which hardware version the owner has (v1.0, v1.0.1 or CST9217) | Decides whether the pinned M5GFX 0.2.36 can detect the board |
| `M5.getBoard()` returns 30 on boot with the pinned libs | Autodetect depends on I2C probes; may need a retry like the Stick-S3 |
| OPI PSRAM actually enabled with `qio_opi` and 16 MB flash | Missing PSRAM degrades rendering |
| Real display size reported by `Display.width()` (466 vs 468) and where the circular edge clips | Safe-area numbers use 466 |
| KEYA/KEYB map to `BtnA`/`BtnB` as read from source; power key behaviour with `M5.BtnPWR` | Button identity |
| `getBatteryLevel()` and `isCharging()` values | Battery claims; make no battery-life claims |
| USB CDC console, download-mode entry, and Improv Serial over native USB | Web installer flow |
| Touch coordinate range and gestures | Raw coordinates are exposed as an option |
| Speaker, mic, vibration, IMU, RTC | Not needed by the firmware core |
| Wokwi or other simulator support | Out of scope per the owner; note for later only |

## Open questions

| Question | Note |
|---|---|
| CST9217 "V1.1" unit | Only mentioned in M5GFX release notes; the docs page lists only v1.0 and v1.0.1 |
| Exact Grove SCL/SDA assignment on PORT.A | Docs list G10/G11 without signal names |
| Whether `default_16MB.csv` satisfies our OTA/NVS rules | Compare with `default_8MB.csv` before use |

## Sources

- https://docs.m5stack.com/en/core/StopWatch (specification, pin map, PlatformIO env, power behaviour, versions)
- https://docs.m5stack.com/en/products/sku/C152 (product page, SKU C152)
- https://docs.m5stack.com/en/core/M5Dial (Dial specification and pin map)
- https://github.com/m5stack/M5Unified/releases (0.2.16, 0.2.22, 0.2.25, 0.2.28, 0.3.0, 0.3.1 notes)
- https://github.com/m5stack/M5GFX/releases (0.2.21, 0.2.22, 0.3.0, 0.3.1 notes)
- https://www.cnx-software.com/2026/05/22/m5stack-stopwatch-esp32-s3-devkit-offers-1-75-inch-touch-amoled-microphone-speaker-and-gpio-expansion/
- https://www.hackster.io/news/m5stack-s-stopwatch-dev-kit-delivers-an-espressif-esp32-s3r8-in-a-multi-function-watch-form-factor-df2a4b7d2f34
- https://www.mouser.com/en/new/m5stack/m5stack-c152-stopwatch-dev-kit/
- Local: `firmware/.pio/libdeps/sticks3/M5GFX@0.2.36/src/M5GFX.cpp`, `.../lgfx/boards.hpp`,
  `firmware/.pio/libdeps/sticks3/M5Unified/src/M5Unified.inl`, `utility/Power_Class.inl`, `utility/RTC_Class.inl`
