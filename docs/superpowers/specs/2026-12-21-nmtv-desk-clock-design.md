# NM-TV-154 board support + board-agnostic desk-clock demo

## Context

The user owns an NMTech **NM-TV-154** (sold by Heltec as a "NerdMiner" desk clock) and wants to repurpose it:
pre-built template support for the board, plus a demo firmware that is both a usable desk clock and a clean
starting point to copy. Approved decisions: approach **B** (board-agnostic example, NM-TV env first), all four
clock faces, weather with lat/long in `secrets.yaml`, no BLE in the demo, tap/double/long controls, defaults
US Eastern / 12 h / °F, branch `feat/nmtv-desk-clock`, flashing approved after a durable backup.

### Hardware (observed 2026-12-21 over USB serial + esptool; pins from vendor schematic, UNVERIFIED on hardware)
| | |
|---|---|
| Module / chip | ESP32-WROOM-32E-N4, ESP32-D0WD-V3 rev 3.1, 2 cores, 240 MHz, 40 MHz xtal, MAC 28:05:a5:26:de:08 |
| Memory | 4 MB flash (0x68/0x4016), **no PSRAM**, 520 KB SRAM |
| Radio | WiFi 2.4 GHz, Bluetooth Classic + BLE |
| Display | 1.54" ST7789 240x240, SPI: MOSI 13, SCK 14, CS 15, DC 2, MISO -1, RST = chip EN (-1); 40 MHz |
| Power/backlight | IO21 `TFT_EN` (panel power, active low), IO19 `TFT_LED_EN` (backlight, active low) |
| Touch | single capacitive pad "TC" via 0 Ω to **IO32** (touch T9), ESP32 native `touchRead` |
| Other | BOOT on IO0, net `VN` on IO39 (unknown; maybe light sensor), CH340 USB-serial (1a86:7523) |
| Absent | no buzzer/speaker/I2S, no SD, no battery, no IMU |
| Stock | NMMiner v1.8.26 "nm tv 154", licensed; partitions nvs 0x9000, otadata 0xe000, app0 3904K, spiffs, coredump |

Backup already taken: `~/device-backups/nmtv-154/nmtv_stock_full.bin (outside the repo)`
(sha256 `84fe253ea443fbd2d58b931405c6cf4b6ac9a954c2d09c1a1528c8b68cc14e99`).
Sources: https://www.nmminer.com/2026/03/02/how-to-develop-nm-tv-custom-firmware/ (User_Setup + schematic images).

## Approaches

- **A. NM-TV-only example** (pixel-exact faces for 240x240): simplest, not portable.
- **B. Board-agnostic desk-clock example, NM-TV env first** (chosen): faces draw through `layout()`/`draw::`
  so any display board can add an env later; small extra care per face. Chosen because the user wants both a
  daily desk clock and a starting point to copy.
- **C. Clock/weather in the default app**: rejected, AGENTS.md keeps the default app small.

## Decisions (user)
All four faces (digital, analog, word, binary) plus weather, status and about; no BLE in the demo;
tap = next, double = previous, long = face action, last face remembered; defaults US Eastern, 12 h, °F;
weather coordinates in gitignored `secrets.yaml`; `nmtv` stays out of the installer until the user confirms
screen and touch on hardware; flashing approved after a durable backup.

## Design
### 1. Board support (`nmtv` row, default app builds for it)
- `boards/boards.yaml`: `nmtv` row: `driver: lgfx`, `chip: ESP32`, `button_pins: []`, `display: {width: 240, height: 240}`,
  `panel: {type: st7789, invert: true (unverified), bgr: false (unverified), width/height 240, rotation 0,
  spi {host: 2, sck 14, mosi 13, miso -1, cs 15, dc 2, rst -1, hz 40000000}, backlight {pin 19, active_high: false},
  power {pin 21, active_high: false}}`, `touch_pads: [32]`, `battery: false`, **`installer: false`** (user decision:
  flip to `true` in a final commit only after the user confirms screen + touch on their unit).
- New board keys, validated in `scripts/config/board_schema.py`, emitted in `scripts/config/boards.py`:
  - `touch_pads`: list of ESP32 touch-capable GPIOs (validate ∈ {0,2,4,12,13,14,15,27,32,33}, chip ESP32 only).
    Each pad is a **physical button** (counts in `BOARD_PHYSICAL_BUTTONS`/`BOARD_BUTTON_COUNT`), after `button_pins`.
    Macros `BOARD_TOUCH_PAD_PINS {32}`, `BOARD_TOUCH_PADS 1`.
  - `panel.power {pin, active_high}` → `BOARD_PANEL_POWER_PIN` (-1 default), `..._ACTIVE_HIGH`.
- `lib/input/src/TouchPad.h` (pure, header-only, host-tested): baseline from N boot samples, press when
  reading < baseline·(1−drop) and release with hysteresis, slow baseline drift tracking while released.
  `lib/board/src/BoardLgfx.cpp`: drive power pin on before `lcd.init()`, poll `touchRead(pin)` every ~10 ms in
  `update()` feeding `TouchPad`, `isPressed` returns it. Keep file ≤300 lines.
- `platformio.ini`: `[env:nmtv]` extends `cyd_base` (esp32dev, min_spiffs.csv → two 1.9 MB OTA slots, M5GFX);
  add to `default_envs`; keep `scripts/list_envs.py`/`test_platformio_envs.py` in sync.
- Hold-at-boot bond reset on a 1-button board already uses the 5 s hold; the pad works the same way.

### 2. `examples/desk-clock/` (env `nmtv-clock`, mirrors `examples/macro-clicker` wiring)
```
[env:nmtv-clock]  extends env:nmtv; custom_board = nmtv; custom_config = examples/desk-clock/config.yaml
                  build_src_filter = -<*> +<../examples/desk-clock/src/>; -Iexamples/desk-clock/include
                  lib_deps += bblanchon/ArduinoJson@7.x (pin exact)
```
- `config.yaml` (`schema: config_schema.py`): project name "Desk Clock", `ble.enabled: false`, `wifi.enabled: true`,
  `ota.enabled: true`, display brightness, gestures; new sections from `config_schema.py`:
  - `clock: {timezone: "EST5EDT,M3.2.0,M11.1.0", format: 12, ntp: "pool.ntp.org"}` (POSIX TZ validated loosely, format ∈ {12,24})
  - `weather: {enabled: true, units: imperial|metric, refresh_min: 15 (10–180)}`
- Secrets: add `weather_lat`, `weather_lon` to `SECRET_KEYS` in `scripts/config/core.py`, validated as decimal
  degrees in the weather section's `emit`; documented in `secrets.example.yaml`. Missing → `WEATHER_HAS_LOCATION 0`,
  face shows "SET LOCATION IN secrets.yaml". Never in `config.yaml` / manifests (existing packaging secrets test covers).
- Pure, host-tested headers in `examples/desk-clock/include/` (tests `test/test_clock_*`, added to native build_flags `-Iexamples/desk-clock/include`):
  - `ClockMath.h`: hand angles (h,m,s → degrees), 12/24 h formatting, binary digits / bar fractions.
  - `WordClock.h`: 5-minute phrase ("IT IS TWENTY PAST TEN"), grid of letters + which words are lit.
  - `WeatherCodes.h`: WMO code → short label + icon id. `WeatherParse.h`: Open-Meteo JSON → `WeatherNow` (ArduinoJson, works natively).
  - `Pager.h`: screen index next/prev with wrap.
- Firmware sources `examples/desk-clock/src/` (each ≤300 lines):
  - `main.cpp`: wiring only: board → gesture (tap next, double prev, long = face action) → pager → face draw.
    Remembers face index and 12/24 in `Settings` (`lib/store`). Redraw each second (only on change).
  - `Face.h`: `struct Face { const char* name; void (*draw)(Display&, const Model&); void (*action)(Model&); }`
    — one table of 6 faces; `Model` = time `tm`, synced flag, weather snapshot, wifi state/ip, settings.
  - `FaceDigital.cpp`, `FaceAnalog.cpp`, `FaceWord.cpp`, `FaceBinary.cpp`, `FaceWeather.cpp`, `FaceAbout.cpp`;
    status screen reuses `src/StatusView.cpp` (`drawStatus`) via build_src_filter, no copy.
  - Faces draw through `draw::` logical units and `layout()` so they scale; analog/arc shapes need two new shared
    helpers in `lib/display/src/Draw.{h,cpp}` (`draw::line`, `draw::circle`/`fillCircle`) — added once, used by
    analog + weather icons + binary dots (≥3 uses). Adding helpers must not change sticks3 sim PNGs.
  - `TimeSync.cpp`: `configTzTime(TZ, ntp)` once WiFi connects; "--:--" + "SYNCING" until first sync.
  - `Weather.cpp`: FreeRTOS task (core 0) fetches `https://api.open-meteo.com/v1/forecast?latitude=..&longitude=..&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&temperature_unit=..&wind_speed_unit=..&timezone=auto`
    via `HTTPClient` + `WiFiClientSecure` with the built-in CA bundle; snapshot behind a mutex; never blocks `loop()`.
    Long-press on weather face = refresh now. Failure keeps last good data with an age stamp.
  - `About` face (two pages, long press toggles): chip model + revision, cores, CPU MHz, flash size/speed/mode,
    sketch size / free OTA space, heap free / min-ever / largest block, "PSRAM: none", MAC, WiFi RSSI/IP/SSID,
    "BT: Classic+BLE (unused)", "Sound: none", touch pad raw + baseline, uptime, firmware version, reset reason.
- Canvas: 240x240x16 bit = 115 KB > `kMaxInternal16Bytes` → Display falls back to 8-bit RGB332 automatically; keep it.
- Release/CI: `nmtv-clock` ships with no location & OTA off. `nmtv-clock` is skipped by the packager exactly like
  `sticks3-macro` (env name ≠ board id); no `index.json`/installer entry. *(builder call)*
- Builds made with a `secrets.yaml` carry the coordinates: never upload them as releases (note in README/docs).
- ArduinoJson 7 (exact pin) only in `env:nmtv-clock` and `env:native` lib_deps. *(builder call)*
- TouchPad sanity: if a reading rises above the boot baseline by the hysteresis margin, re-baseline (pad was touched
  during boot calibration), so a touched-at-boot pad never stays "pressed". *(builder call)*

### 3. Docs / site
- `docs/hardware/nmtv.md`: hardware table above, schematic notes, how it was identified, backup + restore
  (`esptool write-flash 0x0 nmtv_stock_full.bin`), pins unverified until observed, no battery claims.
- `docs/boards.md`, README board list, `examples/desk-clock/README.md`, `TODO.md` pending physical checks,
  `web/src/content/site.ts` (family/recognition copy), `docs/hardware/screens/nmtv-status.png` via `scripts/sim.py nmtv`.
- AGENTS.md: add `nmtv`, `nmtv-clock` to env list and compile-only claim list until observed; module boundary line for `examples/desk-clock`.

