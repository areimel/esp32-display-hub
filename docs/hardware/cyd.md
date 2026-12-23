# Cheap Yellow Display (CYD) boards: hardware reference

Reference for writing display/touch drivers without the hardware in hand.
Compiled from web sources (listed at the end), cross-checked against the local
M5GFX source. **Nothing here was observed on hardware.** See
"Not verified on hardware" for conflicts and gaps.

## 1. Which board do I have?

All "ESP32-2432S028*" boards carry the same model text. Count USB ports and
check the silkscreen/box ("7789" marks the ST7789 panel).

| Name used here | Ports | Panel | Evidence |
|---|---|---|---|
| **028R original** | 1x micro-USB | ILI9341 | all sources agree |
| **028 "2-USB" / CYD2USB** (rzeldent `Rv3`) | micro-USB + USB-C | ST7789 | witnessmenow, atomic14, rzeldent, forum |
| **028 USB-C only** (rzeldent `Rv2`) | USB-C only | ILI9341, different init sequence | single source (rzeldent) |

**Likely identity of "USB-C version": rzeldent `ESP32-2432S028Rv2`.** USB-C
only, ILI9341, XPT2046, same pins as the original, but a different vendor
init. The witnessmenow troubleshooting page also mentions a "Type-C version"
(EN capacitor is C5 instead of C4). Other USB-C-only CYDs are not
pin-compatible with the 028 (JC2432W328, 2432S032, possibly 2432S024; see
section 5). Software check: read the panel ID at boot (section 7). ILI9341
returns `00 93 41` on RDID4 (0xD3); ST7789 returns ID on 0x04 (`85 85 52` or
`81 81 B3` reported). A USB-C-only 028 with ILI9341 that shows wrong
contrast/gamma needs the Rv2 init, not the stock one.

## 2. Common to the 028 family (ESP32-2432S028R/Rv2/Rv3)

| Item | Value |
|---|---|
| Module | ESP32-WROOM-32, 4 MB flash, no PSRAM, dual-core 240 MHz |
| PlatformIO `board` | `esp32dev` (rzeldent also ships `esp32-2432S028R` JSON: 4 MB, DIO 40 MHz) |
| USB-serial | CH340 (commonly CH340C; not stated explicitly by any source) |
| Display | 240x320 portrait native, 16-bit RGB565, 4-wire SPI on **HSPI** (SPI2) |
| Display pins | MOSI 13, MISO 12, SCK 14, CS 15, DC 2, RST none (tied to EN) |
| Backlight | GPIO 21, active HIGH (on-off or PWM; shared with P3) |
| Touch | XPT2046 on its **own** bit-bang/VSPI-pin set: CLK 25, MOSI 32, MISO 39, CS 33, IRQ 36 |
| SD card | VSPI pins: CS 5, SCK 18, MISO 19, MOSI 23 (separate from display bus) |
| RGB LED | R 4, G 16, B 17, **active LOW** |
| LDR | GPIO 34 (analog, input only) |
| Speaker | GPIO 26 (DAC2) to on-board amp; connector P4 (26, GND) |
| BOOT button | GPIO 0 (active LOW); RESET = EN |
| P1 (JST UART) | VIN, TX (1), RX (3), GND |
| P3 | GND, 35 (input only, no pull-up), 22, 21 (backlight) |
| CN1 | GND, 22, 27, 3V3 (I2C: SCL 22, SDA 27; 27 has a board pull-up) |
| Free GPIO | 22, 27, 35 (in only); 1/3 if the UART is unused; 4/16/17 if the LED is unused; 5/18/19/23 if no SD |
| Power | 5 V via USB; on-board LDO(s); solder jumpers JP0/JP3 pick 5/3.3 V for TFT/ESP32 LDOs |
| 2-USB quirk | USB-C port lacks CC resistors: **C-to-C cables do not power it**; use A-to-C |
| Auto-flash quirk | "Wrong boot mode (0x13)": replace EN cap C4 (C5 on Type-C board) with 1 to 10 uF |

Touch details: XPT2046 is not multi-touch. Pressure threshold ~400 to 600 (Z).
Display and touch are on **different** buses, so `bus_shared = false`.
SD is on a third pin set; the SD and display never share a bus on this family.

### Display settings per 028 variant

| | 028R (ILI9341) | 2-USB (ST7789) | USB-C Rv2 (ILI9341) |
|---|---|---|---|
| SPI write freq | 40 MHz known good (24 MHz rzeldent; 55 MHz TFT_eSPI; 80 MHz in one LGFX config) | same list; 40 MHz is a safe start | 40 MHz presumed (unverified) |
| SPI mode | 0 | 0 (rzeldent lists 3; LovyanGFX ST7789 normally mode 0) | 0 |
| Read freq | 16 MHz (MISO may be unconnected on Rv3; avoid reads) | 16 to 20 MHz | 16 MHz |
| Colour order | BGR panel; LovyanGFX `rgb_order = false` | see disagreements | as 028R |
| Inversion | none (`invert = false`) | **see disagreements** (TFT_eSPI: `ST7789_DRIVER`, `TFT_RGB_ORDER TFT_BGR`, `TFT_INVERSION_OFF`; README: `invertDisplay(1)`) | none |
| Rotation | `offset_rotation = 2` in one LGFX file; X mirrored in rzeldent | `offset_rotation = 0`, no mirroring (rzeldent) | X mirrored (rzeldent) |
| Gamma | stock | washed-out if ILI9341 driver used; ST7789 init fixes | needs different init |

LovyanGFX convention (`Panel_LCD.inl`): `rgb_order = false` writes MADCTL BGR
(correct for these panels); `invert = true` sends INVON at init.

### Touch calibration (resistive, per-unit; start values only)

| Source | x_min | x_max | y_min | y_max | notes |
|---|---|---|---|---|---|
| ESPHome (RyanEwen) | 280 | 3860 | 340 | 3860 | mirror_x: true |
| TFT_eSPI example (RNT) | 200 | 3700 | 240 | 3800 | rotation 1 |
| LovyanGFX default | 300 | 3900 | 400 | 3900 | M5GFX-less upstream default |

Use `getTouchRaw`/`setTouchCalibrate` (LGFXBase.hpp:1514-1521) to calibrate and
store the 8 parameters in NVS. The 2-USB LGFX config uses touch
`offset_rotation = 2`.

## 3. 028 boards: LovyanGFX configs

Compile-checked (esp32dev, pioarduino 55.03.312-1, M5GFX from this repo's
libdeps, both variants link), **not run on hardware**. Combined into one
config (also valid for 2432S024R, whose pins are in section 4):

```cpp
#include <M5GFX.h>
#include <lgfx/v1/panel/Panel_ST7789.hpp>   // not pulled in by M5GFX.h; also pulls Panel_LCD.hpp
#include "Panel_ILI9341.h"                  // project copy, see section 6
#include "Touch_XPT2046.h"                  // project copy, see section 6

class CydSt7789 : public lgfx::LGFX_Device {   // 2-USB board
  lgfx::Panel_ST7789 _panel; lgfx::Bus_SPI _bus; lgfx::Light_PWM _light;
  Touch_XPT2046 _touch;
 public:
  CydSt7789() {
    { auto c = _bus.config();
      c.spi_host = SPI2_HOST; c.spi_mode = 0;
      c.freq_write = 40000000; c.freq_read = 16000000;
      c.spi_3wire = false; c.use_lock = true; c.dma_channel = SPI_DMA_CH_AUTO;
      c.pin_sclk = 14; c.pin_mosi = 13; c.pin_miso = 12; c.pin_dc = 2;
      _bus.config(c); _panel.setBus(&_bus); }
    { auto c = _panel.config();
      c.pin_cs = 15; c.pin_rst = -1; c.pin_busy = -1;
      c.panel_width = 240; c.panel_height = 320;
      c.memory_width = 240; c.memory_height = 320;
      c.offset_x = 0; c.offset_y = 0; c.offset_rotation = 0;
      c.dummy_read_pixel = 16; c.dummy_read_bits = 1; c.readable = true;
      c.invert = true;       // starting guess; see disagreements: flip if colours look negative
      c.rgb_order = false;   // true if red and blue are swapped
      c.dlen_16bit = false; c.bus_shared = false;
      _panel.config(c); }
    { auto c = _light.config();
      c.pin_bl = 21; c.invert = false; c.freq = 12000; c.pwm_channel = 7;
      _light.config(c); _panel.setLight(&_light); }
    { auto c = _touch.config();
      c.x_min = 300; c.x_max = 3900; c.y_min = 3900; c.y_max = 300;  // calibrate
      c.pin_int = 36; c.bus_shared = false; c.offset_rotation = 2;
      c.spi_host = SPI3_HOST; c.freq = 1000000;  // the firmware bit-bangs instead: SD needs SPI3
      c.pin_sclk = 25; c.pin_mosi = 32; c.pin_miso = 39; c.pin_cs = 33;
      _touch.config(c); _panel.setTouch(&_touch); }
    setPanel(&_panel);
  }
};
```

Original ILI9341 board: identical class with `Panel_ILI9341 _panel`,
`c.dummy_read_pixel = 8`, `c.invert = false`, `c.rgb_order = false`,
touch `offset_rotation = 0` (one source uses 2 for display; start at 0 and rotate
until touch matches), same bus/light/touch blocks. The two boards share all
pins, so a single `LGFX_Device` templated on panel type works (this is what the
compile test did). Use `setRotation(1)` for 320x240 landscape. Backlight:
`setBrightness(0..255)` via Light_PWM.

## 4. Other CYD boards (all classic ESP32-WROOM-32, 4 MB, no PSRAM)

Pin data is from rzeldent board JSONs unless noted. All share SD CS 5, SCK 18,
MISO 19, MOSI 23; RGB LED R4/G16/B17; LDR 34; speaker 26. Display bus is always
SPI2: MOSI 13, MISO 12, SCK 14, CS 15, DC 2, RST none.

| Model | Panel / res | Backlight | Touch | Touch pins | Notes |
|---|---|---|---|---|---|
| 2432S024R | ILI9341 240x320 2.4" | **27** | XPT2046 sharing display SPI | CS 33, IRQ 36 | micro-USB (table) / USB-C (appendix): unresolved; some batches ST7789 |
| 2432S024C | ILI9341 (same) | 27 | CST816S/CST820 I2C 0x15 | SDA 33, SCL 32, RST 25, INT 21 | rzeldent file says CST816S |
| 2432S032R | ST7789 IPS 240x320 3.2" | 27 | XPT2046 sharing display SPI | CS 33, IRQ 36 | micro-USB; some revisions add IP5306 charger |
| 2432S032C | ST7789 | 27 | GT911 I2C 0x5D | SDA 33, SCL 32, INT 21, RST 25 | no inversion flag in rzeldent |
| 3248S035R | ST7796 320x480 3.5" | 27 | XPT2046 sharing display SPI | CS 33, IRQ 36 | SPI 24 MHz, BGR, X mirrored |
| 3248S035C | ST7796 | 27 | GT911 I2C 0x5D | SDA 33, SCL 32, INT 21, RST 25 | atomic14: INT tied to GND on some units, poll only |
| JC2432W328C (Guition) | ST7789 240x320 2.8" | **27 (PWM)** | CST816 (CST820) I2C | SDA 33, SCL 32, RST 25, INT not used | **USB-C only**; not pin-compatible with 028; I2C bus also on CON2/3 (SDA 21, SCL 22); ESPHome swap_xy, mirror_y; LGFX/TFT_eSPI: ST7789 needs inversion (atomic14) |

For boards with a shared SPI touch (024R/032R/3248S035R): LovyanGFX
`bus_shared = true`, `spi_host = SPI2_HOST`, same SCLK/MOSI/MISO as the display,
`pin_cs = 33`, `pin_int = 36`, touch `freq` 1 to 2 MHz.

### Panel summary for these boards

| Controller | M5GFX has it? | Use |
|---|---|---|
| ST7789 | `lgfx::Panel_ST7789` | 2-USB 028, 032, JC2432W328 |
| ILI9341 | **No** (only Panel_ILI9342) | copy upstream init, section 6 |
| ST7796 | **No** | upstream LovyanGFX `Panel_ST7796`, copy as above |
| XPT2046 | **No** | project copy, section 6 |
| GT911 | `lgfx::Touch_GT911` (addr set via `i2c_addr`; boards use 0x5D) | 032C, 3248S035C |
| CST816S | `lgfx::Touch_CST816S` (addr 0x15) | 024C, JC2432W328 |

## 5. Out of scope: ESP32-S3 RGB-parallel boards

ESP32-8048S043 (800x480), 4827S043 (480x272), 8048S050/070, 4848S040: ESP32-S3
with 16 MB flash and 8 MB PSRAM, 16-bit parallel RGB (ST7262/ST7701) driven by
the LCD peripheral, GT911/XPT2046 touch. Different chip (needs an ESP32-S3
build, PSRAM framebuffer, `Bus_RGB`/`Panel_RGB`), 16 GPIOs for the panel, per-board
pin maps that do not transfer between sizes (7" has v1.1/v1.3 variants).
The checked M5GFX tree has no `Bus_RGB`/`Panel_RGB` (esp32s3 platform dir holds only
`Bus_Parallel8/16`). Deferred until requested.

## 6. M5GFX integration (checked in local source)

M5GFX (`firmware/.pio/libdeps/sticks3/M5GFX`) is the LovyanGFX v1 fork. `M5GFX` itself is
`class M5GFX : public lgfx::LGFX_Device` (M5GFX.h:191), so a custom
`lgfx::LGFX_Device` subclass is supported. Findings:

- `#include <M5GFX.h>` brings in `LGFXBase.hpp` (Panel_Device, Touch.hpp),
  `LGFX_Sprite`, and `platforms/device.hpp` (Bus_SPI, Bus_I2C, Light_PWM for
  ESP32 targets). Both `Bus_SPI` and `Light_PWM` are available with that one
  include.
- **Panels and touch are NOT included by `M5GFX.h`.** They are included only by
  `M5GFX.cpp`. Add explicit includes:
  `#include <lgfx/v1/panel/Panel_ST7789.hpp>` (also `Panel_ST7735`, `Panel_ILI9342`,
  `Panel_GC9A01`, `Panel_LCD` base) and
  `#include <lgfx/v1/touch/Touch_GT911.hpp>` / `Touch_CSTxxx.hpp` /
  `Touch_FT5x06.hpp` / `Touch_CHSC6540.hpp`. The `.inl` implementations are
  already compiled into the library (`lgfx_v1_panel.cpp`, `lgfx_v1_touch.cpp`),
  so no extra link steps. Panel_ST7789/ILI9342 are header-only structs.
- **Missing from this M5GFX:** `Panel_ILI9341`, `Panel_ILI9341_2`, `Panel_ST7796`,
  `Touch_XPT2046` (grep found no files). `Panel_ILI9342` is a different
  320x240 controller (its init is not guaranteed for ILI9341; do not substitute
  blindly). Workaround verified to compile:
  a project-local `struct Panel_ILI9341 : lgfx::Panel_LCD` overriding
  `getInitCommands(0)` with the upstream list (upstream FreeBSD licence), and a
  project-local `Touch_XPT2046 : lgfx::ITouch` copied from upstream
  `Touch_XPT2046.inl` (uses `lgfx::spi::init/beginTransaction/readBytes/endTransaction`
  from `platforms/common.hpp`, which M5GFX provides with the 4-argument `init`).
  `CMD_GAMMASET`, `CMD_SLPOUT`, `CMD_IDMOFF`, `CMD_DISPON`, `CMD_INIT_DELAY` are
  available as `Panel_LCD` protected constants. ST7796 can use the same pattern.
- Gotcha: `Panel_ST7789`'s constructor sets `panel_height = memory_height = 320`
  and `dummy_read_pixel = 16`; width stays 240. Its init (2025 revisions) has
  PORCTRL/FRCTRL2 commented out, i.e. it uses the panel's reset defaults.
- Gotcha: `lgfx::LGFX_Device` constructors must call `setPanel()` last (as above);
  M5Unified's auto-detect is irrelevant on CYD: do not call `M5.begin()` display
  autodetect, create the custom device yourself (M5Unified is not needed for CYD).
- Gotcha: M5GFX in `firmware/.pio/libdeps/sticks3` reports `version=0.3.0` in
  `library.properties` although `firmware/platformio.ini` pins 0.2.36 (header mismatch;
  the pin resolves to whatever the registry returned). Re-check after any bump.
- A compiled sanity project for this section lives only in the author's scratch
  directory (not committed): esp32dev, `Flash 385 KB`, builds both variants.

### Partitions / fit

The former `esp32` env (BLE + WiFi, no display; the env is removed) produced
`firmware.bin` 1,205,136 B in this repo's last local build. The default 4 MB
partition table gives a 1,310,720 B app slot (`default.csv`, 0x140000). M5GFX
adds roughly 100 to 130 KB (estimate from the test build vs bare Arduino);
**WiFi + display will probably not fit `default.csv`**. Use `min_spiffs.csv` (1.9 MB app slots, OTA) or
`huge_app.csv` (3 MB, no OTA).

## 7. Panel identification at boot (software)

Read `RDDID` (0x04, 3 bytes) and ILI9341 `RDID4` (0xD3): ILI9341 `00 93 41`;
ST7789 families `85 85 52` / `81 81 B3` (displayengineer). `readPanelID()` does not exist in this M5GFX; read via `Panel_Device` command
reads (`readCommand`) with `readable = true`, unverified. Note Rv3
boards have **MISO not connected** (rzeldent), so reads fail there: fall back to
a compile-time board choice or a user-selected profile.

## Not verified on hardware

Everything in this document. Specifically unconfirmed or conflicting:

1. **ST7789 inversion/order on the 2-USB board (the owner's board).**
   Sources disagree: witnessmenow README says colours are inverted and fix with
   `invertDisplay(1)`; its `User_Setup.h` uses `TFT_INVERSION_OFF` with
   `TFT_BGR`; a Gume issue finally ships BGR **plus** inversion ON; an Arduino
   forum LovyanGFX config uses `invert=false, rgb_order=false` at 80 MHz;
   openHASP uses inversion on an ILI9342 driver; one forum post says
   `rgb_order=true` (unconfirmed which panel). Plan: ship `invert=true,
   rgb_order=false` as the starting point, expose both as one-line options, and
   record the owner's result. (TFT_eSPI's `TFT_INVERSION_OFF` is not the same
   meaning as LovyanGFX `invert=false`; ST7789 drivers differ in default.)
2. SPI mode for ST7789 (rzeldent 3 vs LovyanGFX 0) and best frequency
   (24 to 80 MHz reported; 40 MHz is a conservative guess).
3. Rv2 (USB-C only, ILI9341) differences: single-source; the init difference is
   not described anywhere. Whether this is the owner's "USB-C version" is a
   guess; confirm by port count + panel ID read.
4. Which other CYDs are USB-C only: JC2432W328 yes (atomic14); 2432S024
   conflicting (table: micro-USB, appendix: USB-C); 2432S032 listed micro-USB.
5. Backlight is GPIO 21 on 028 boards but GPIO 27 on 024/032/3248S035 and
   JC2432W328 (rzeldent). One RNT reader's 028 used backlight 27, so unit-level
   variation exists. "New pattern" 2.8" boards (lcdwiki ESP32-32E) differ: no
   LDR, PWM backlight, battery support, moved buttons.
6. Touch calibration: only third-party examples; per-unit. Rv3 uses `mirror_x`
   in rzeldent; LGFX 2-USB file uses `offset_rotation=2`.
7. 2432S024C touch: rzeldent says CST816S, atomic14/table says CST820; M5GFX
   `Touch_CST816S` default address 0x15. INT pin presence on JC2432W328: ESPHome
   workshop says do not configure it.
8. USB-serial chip is CH340 by inference only. Speaker amp part and DAC audio
   quality (poor per one report) unverified. SD-card + display SPI contention
   reported by one RNT commenter; this doc assumes separate buses.
9. Whether WiFi + display fits is an estimate (section 6).
10. 3248S035C GT911 INT tied to GND on some units (atomic14); not in rzeldent.

## Sources

- https://github.com/witnessmenow/ESP32-Cheap-Yellow-Display (README, PINS.md, cyd.md, TROUBLESHOOTING.md, DisplayConfig/CYD2USB/User_Setup.h)
- https://github.com/rzeldent/platformio-espressif32-sunton (README; esp32-2432S028R/Rv2/Rv3, 2432S024R/C, 2432S032R/C, 3248S035R/C JSONs)
- https://github.com/rzeldent/esp32-smartdisplay
- https://www.atomic14.com/esp32/boards/cheap-yellow-display/ and /guition-jc2432w328/
- https://esphome-workshop.pages.dev/devices/jc2432w328c
- https://randomnerdtutorials.com/cheap-yellow-display-esp32-2432s028r/
- https://mischianti.org/esp32-2432s028-cheap-yellow-display-high-resolution-pinout-datasheet-schema-and-specs
- https://www.displayengineer.com/compatible/esp32-2432s028r-cyd
- https://protoship.dev/boards/cheap-yellow-display
- https://forum.arduino.cc/t/2-4-tft-240x320-vs-cyd-esp32-2432s028/1407350
- https://forum.arduino.cc/t/new-pattern-of-the-cheap-yellow-display-cyd/1421085
- https://github.com/moononournation/Arduino_GFX/discussions/414
- https://github.com/iamankushpandit/Gume/issues/200
- https://community.home-assistant.io/t/esp32-2432s028r-sunton-2-8-cyd-config/780600
- https://github.com/lovyan03/LovyanGFX (Panel_ILI9341.hpp, Touch_XPT2046.hpp/.inl, discussion 411)
- Local: `firmware/.pio/libdeps/sticks3/M5GFX/src/` (M5GFX.h, M5GFX.cpp, lgfx/v1/{panel,touch,platforms})
