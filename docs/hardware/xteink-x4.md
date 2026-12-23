# XTEINK X4 (e-ink reader) hardware reference

Research for board support, written from source code, not from a device:
**nothing here has been observed on hardware by this project** (see [Not
verified on hardware](#not-verified-on-hardware)). Only the original **X4** (ESP32-C3) is covered.
Sources and file paths are at the end.

## At a glance

ESP32-C3 (single core), 16 MB flash, 400 KB SRAM (CrossPoint: ~380 KB usable),
**no PSRAM**, no touch, no frontlight. Panel Good Display GDEQ0426T82, 4.26",
800x480 B/W (4-gray via custom LUT), SSD1677 (see the controller-variant warning), native landscape
800 (source) x 480 (gate). 7 buttons (6 on two ADC ladders, power on a GPIO). microSD on the **same
SPI bus as the display**. LiPo read on GPIO0 through a 2:1 divider. Native USB-Serial-JTAG (CDC).

## Pin map

| Function | GPIO | Notes |
|---|---|---|
| EPD SCLK / MOSI | 8 / 10 | SPI, **shared with SD**; GPIO8 is a C3 strapping pin |
| SPI MISO | 7 | Only the SD card drives it; the SSD1677 has no readback |
| EPD CS | 21 | Also U0TXD: no usable UART0 console, log over USB CDC |
| EPD DC / RST / BUSY | 4 / 5 / 6 | DC low = command; RST active low; **BUSY high = busy** |
| SD CS | 12 | |
| Button ADC groups | 1 / 2 | Back, Confirm, Left, Right / Up, Down (GPIO2 is a strapping pin) |
| Power button | 3 | `INPUT_PULLUP`, **active low** |
| Battery sense | 0 | ADC1; reading x 2.0 = battery mV |
| USB detect | 20 | Also U0RXD; HIGH = USB power present |
| Battery latch | 13 | Drive HIGH to stay powered; LOW = battery power-off |
| USB D-/D+ | 18 / 19 | Fixed C3 USB-Serial-JTAG pins |

A separate hardware reset button exists (not a GPIO). Never hold GPIO2/8 at a level through reset.
No source uses GPIO9 (BOOT) on this board.

## Display

### Geometry and RAM

* Buffer 800 x 480 / 8 = **48,000 bytes**, 100 bytes per row, MSB = leftmost
  pixel, row 0 = top of the landscape image. **1 = white, 0 = black.**
* Two 1-bit RAM planes: `0x24` (BW, current) and `0x26` (RED, "previous frame"
  for differential updates); grayscale uses them as LSB/MSB.
* Gates are reversed: data entry mode `0x01` (X inc, Y dec) and the RAM window
  Y is reversed (`y_rev = 480 - y - h`), so a top-to-bottom image is upright.
  `0x44`/`0x4E` X values are **pixels** (low, high); partial windows need x and
  w multiples of 8.

### SPI and reset

SPI mode 0, MSB first. The community SDK runs **40 MHz** (its guide: spec is 20 MHz, "40 MHz
works"); FreeInk defaults to **16 MHz** (80 MHz APB / 5) with 40 MHz opt-in
(`FREEINK_X4_OVERCLOCK_SPI`). Start at 16 MHz. Reset: RST high, 20 ms, low 2 ms, high, 20 ms; then
wait for BUSY.

### Init sequence (SSD1677; same in SDK, GxEPD2 and M5GFX)

After reset: `0x12` soft reset (wait BUSY); `0x18`=`0x80` (internal temperature sensor); `0x0C`=`AE
C7 C3 C0 40` (booster; FreeInk stock parity ends in `80`);
`0x01`=`DF 01 02` (479 gates, SM=1); `0x3C`=`0x01` (SDK/GxEPD2; FreeInk stock
uses `0x80` at init, `0xC0` per refresh); full-screen RAM window (`0x11`=`0x01`,
`0x44`, `0x45`, `0x4E`, `0x4F`); `0x46` and `0x47`=`0xF7` (clear BW and RED
RAM to white), waiting for BUSY after each.

### Refresh modes

Send `0x21` (display update control 1), `0x22` (mode byte), `0x20` (master activation), then wait
while BUSY is HIGH (SDK timeout 30 s).

| Mode | `0x21` | `0x22` | Notes | Time (library constants, not measured here) |
|---|---|---|---|---|
| Full | `0x40` | `0x34` (+`0xC0` if panel off, +`0x03` to power off) | SDK; full waveform, clears ghosting | ~1.6 s |
| Half | `0x40` | `0xD4` after `0x1A`=`0x5A` | SDK comment: "1720ms" | ~1.7 s |
| Fast (built-in LUT) | `0x00` | `0x1C` | SDK default; differential vs RED | FreeInk quotes ~77-85 ms |
| Partial (vendor) | `0x00` | `0xFC` | GxEPD2 and FreeInk stock parity; less ghosting | ~500-600 ms |

GxEPD2 full uses `0x22`=`0xD7` after `0x1A`=`0x5A` (or `0xF7` for extended temperature); GxEPD2
power on `0xE0` (~100 ms), off `0x83` (~200 ms).

After a fast or partial refresh write the new frame to RED (`0x26`) so the next differential update
has the right "previous" image (SDK does this, about 100 ms extra). After a full or half refresh
write the frame to both planes. FreeInk warns `0x1C` can ghost on some panels over long sessions.

**Grayscale:** SDK uses a custom 110-byte LUT (`0x32`, `0x03`, `0x04`, `0x2C`),
dark-gray plane to `0x24`, light+dark to `0x26`, then a revert LUT; needs a second 48 KB buffer. Out
of scope for a first B/W version.

**Power down:** `0x21`=`0x40`, `0x22`=`0x03`, `0x20`, wait BUSY, then
`0x10`=`0x01` (deep sleep). Power the panel down before the ESP sleeps; waking
the controller needs a reset pulse and full re-init.

### Controller variant warning

FreeInk's `XteinkDetect.cpp` says X4-family boards "can carry either UltraChip part": some units
have a **UC8179/UC8279** controller instead of an SSD1677 (different commands and waveforms; the
SSD1677 init would leave them blank). FreeInk bit-bangs the UC81xx `0x70` (VER) read on MOSI: an
SSD1677 does not answer (uniform bus); a UC81xx returns `00 00 <id> ..` (id `01`/`40` = UC8179; `02
03 41 42 67 68 69` = UC8279). The OEM firmware's NVS
`hw_calib`/`screenType` (1/0x0B = UC8179, 2/0x0C = UC8279) is called unreliable.
How common this is on the original X4 is unknown. **Do not erase NVS.** The first hardware test must
log which controller the unit has.

## Buttons

Six buttons share two ADC pins through resistor ladders. Use `analogRead` (12-bit) with
`analogSetAttenuation(ADC_11db)`; idle reads ~4095 (every button band is below 3900). Debounce in
the SDK: 5 ms.

| Pin | Button | Average raw (3 units, range) | Rule (`ADC_RANGES_1 = {3900,3100,2090,750}`, `ADC_RANGES_2 = {3900,1120}`) |
|---|---|---|---|
| GPIO1 | Back | 3512 (3470-3597) | `3100 < v <= 3900` |
| GPIO1 | Confirm | 2694 (2655-2760) | `2090 < v <= 3100` |
| GPIO1 | Left | 1493 (1470-1530) | `750 < v <= 2090` |
| GPIO1 | Right | ~5 (3-6) | `v <= 750` |
| GPIO2 | Up | 2242 (2205-2300) | `1120 < v <= 3900` |
| GPIO2 | Down | ~5 (3-6) | `v <= 1120` |
| GPIO3 | Power | digital | `digitalRead == LOW` |

Thresholds are midpoints of values the SDK authors recorded on real devices; one button per ladder
is detected at a time. CrossPoint uses a half-second Power long press to switch on/off and wakes
from deep sleep on GPIO3 low.

## SD card

SPI **shared with the display** (SCLK 8, MOSI 10, MISO 7), CS GPIO12 (display CS is GPIO21; keep
both idle HIGH), no card-detect pin known (`begin()` failing = no card). Library: **SdFat**
`^2.3.1`, `sd.begin(12, 40000000)` (SDK; FreeInk allows a per-board override, default 40 MHz).

Sharing rules: one CS asserted at a time; own `SPISettings` per transaction; call `SPI.begin(8, 7,
10, -1)` once and share one `SPIClass` (the SDK display code uses `SPI.begin(8, -1, 10, 21)`,
CrossPoint's HAL `SPI.begin(8, 7, 10, 21)`). CrossPoint SdFat flags: `USE_SPI_ARRAY_TRANSFER=1` (~3x
faster reads),
`USE_UTF8_LONG_NAMES=1`.

## Battery, charging, power

* **Voltage:** `analogReadMilliVolts(0) * 2.0` = battery mV (`BatteryMonitor`
  and FreeInk `XTEINK_X4` divider 2.0; default 11 dB attenuation).
* **Percent:** SDK cubic fit, clamped 0-100:
  `-144.9390*V^3 + 1655.8629*V^2 - 6158.8520*V + 7501.3202` (V in volts;
  approximate, not a fuel gauge).
* **Charging/USB:** GPIO20 `INPUT`, HIGH = USB power. No charge-status pin is
  read on the original X4, so charging vs full is indistinguishable.
* **Power-off:** GPIO13 gates the battery MOSFET; CrossPoint deep sleep does
  `gpio_hold_dis(13)`, OUTPUT LOW, `gpio_hold_en(13)`. One hardware revision
  does not self-latch (stays on only while the button is held), so drive GPIO13
  HIGH at boot (no-op on self-latching units).

## USB, console and build settings

USB is the C3 USB-Serial-JTAG. CrossPoint flags: `-DARDUINO_USB_MODE=1 -DARDUINO_USB_CDC_ON_BOOT=1`;
it ends `HWCDC` before deep sleep so USB-powered wake works. Never block waiting for serial.
CrossPoint env: board
`esp32-c3-devkitm-1`, `board_build.flash_size`/`board_upload.flash_size` 16MB,
`board_upload.maximum_size = 16777216`, `flash_mode = dio`,
`board_upload.offset_address = 0x10000`, custom `partitions.csv`, pioarduino
platform 55.03.311.

Partitions (`partitions.csv`): nvs 0x9000/0x5000, otadata 0xE000/0x2000, app0 0x10000/0x640000 (6.25
MB), app1 0x650000/0x640000, spiffs 0xC90000/0x360000, coredump 0xFF0000/0x10000.

Fit: the `x4` env sets `board_build.flash_size = 16MB` and uses
`firmware/boards/partitions/xteink_x4.csv`, which mirrors the table above (the default 4 MB layout
would not match the flash or the stock map). A WiFi + display image should fit a 6.25 MB slot (not
built here). Flash only the app at `0x10000` as CrossPoint's `esptool` command does, leaving
bootloader, partition table and NVS alone. The packager (`firmware/scripts/firmware_images.py`)
emits bootloader, partitions and boot_app0 parts, but the `x4` row has `installer: false`, so no
web installer manifest is written for it.

## RAM budget (no PSRAM)

~380 KB usable SRAM. A 1-bit 800x480 sprite is 48 KB contiguous; `EInkDisplay` adds 48 KB (single
buffer) or 96 KB (dual); M5GFX `Panel_SSD1677` 96 KB. WiFi + lwIP not measured here.
CrossPoint strips WiFi IRAM options, shrinks task stacks and caches to SD to fit, so WiFi
+ a 48 KB sprite is plausible but **tight and unverified**. The display module must allocate the
sprite once at boot (before WiFi fragments the heap), use **no second full framebuffer**, and
stream chunks to the controller.

## Library options

* **(a) GxEPD2** `GxEPD2_426_GDEQ0426T82` (v1.6.9, `src/gdeq/`): exists; the raw
  class (`writeImage`, `refresh`, `hibernate`) needs no framebuffer, paged
  `GxEPD2_BW` needs Adafruit_GFX. **GPL-3.0**: would cover released firmware
  binaries; this project is MIT.
* **(b) open-x4 `EInkDisplay`** (MIT, `libs/display/EInkDisplay`, has
  `library.json`, usable by git URL): exact X4 pins, grayscale, proven; private
  fixed buffer (+48 KB with `EINK_DISPLAY_SINGLE_BUFFER_MODE`, +96 KB default);
  no raw-pointer write (`setFramebuffer` copies).
* **(c) M5GFX `Panel_SSD1677`** (pinned 0.2.36, `lgfx/v1/panel/`, 800x480,
  PaperMono on S3): 96 KB buffer, 4-gray class wants PSRAM, no C3 autodetect,
  shared-bus config untested. Not recommended; the other panel classes there
  (`GDEW0154*`, `IT8951`, `EPDiy`) do not fit.

### Recommendation

Write a small in-house MIT e-paper backend (~200 lines) ported from the SDK's init, RAM-window and
refresh sequences above. It takes a `const uint8_t*` 48,000-byte buffer and writes it to `0x24` (and
`0x26` after a fast refresh) in chunks (e.g. 4 KB, `SPI.writeBytes`), so there is **no extra
framebuffer**; offers full / half / fast refresh and `hibernate()` (default fast, full refresh every
N frames); follows the shared-SPI rules and a runtime controller check. Fallback: (b) in
single-buffer mode if 48 KB is affordable; (a) only if GPL-3.0 in released binaries is accepted.

### Handing an M5Canvas sprite to the driver

A 1-bit `LGFX_Sprite` (`setColorDepth(1)`, `createSprite(800, 480)`) stores pixels **MSB-first,
row-major, `(w+7)/8` = 100 bytes per row** (bit position
`-(index+bits) & 7` in `LGFX_Sprite.inl`). That equals the controller RAM
layout, so `getBuffer()` can go straight to the raw write. Polarity: a 1-bit sprite is palette-based
and `createPalette()` does not set colours; call
`setPaletteGrayscale()` (index 0 black, 1 white = panel polarity, 1 = white)
or `setBitmapColor(white, black)`, and check one frame. If inverted, use `~b` in the chunk loop
(GxEPD2's `invert` parameter does the same).

Rotation: keep the sprite at the **native 800x480**; for portrait use the sprite's `setRotation()`
(transforms drawing coordinates, not the buffer; which index maps to which side is untested).
CrossPoint maps logical to panel pixels: Portrait `phyX = y, phyY = 479 - x`; PortraitInverted `phyX
= 799 - y, phyY = x`; landscape identity.

## SD library notes (`firmware/lib/storage`)

Arduino `SD` (SPI): bundled, FAT16/32, `SD.begin(cs, SPIClass&, freq)`, simple.
`SD_MMC`: SDMMC peripheral on fixed pins; unusable here (X4 and CYD wire the
card on SPI). SdFat (greiman): FAT16/32/exFAT, UTF-8 names, `SHARED_SPI`, faster with
`USE_SPI_ARRAY_TRANSFER`; CrossPoint's choice because it shares the bus and streams large files. A
wrapper takes `{cs, sck, miso, mosi, freq, SPIClass*}` from board config. X4: shared bus 8/10/7, CS
12. CYD: dedicated VSPI (CS 5, MOSI 23, MISO 19, SCK 18). Prefer Arduino `SD` (no dependency); keep
SdFat as an option.

## Flashing, recovery and bricking risk (read before flashing)

**Unlocked** units (bought from xteink.com, per CrossPoint) flash normally over
the USB-Serial-JTAG port. **USB-locked** units (some third-party sellers) block USB flashing; a
community report says Xteink burned an eFuse so the chip refuses serial download mode "regardless of
TX, RX or boot pins". CrossPoint's OTA "Xteink Unlocker" and SD `update.bin` route support **only
CrossPoint and CrossInk**; CrossPoint warns any other firmware "may permanently brick the device or
leave it permanently stuck on that firmware with no recovery path". This firmware has no known
unlock path.

**Before the first flash (mandatory):**

1. Check lock status: known **data** cable, device awake, does a serial port
   appear? (Try another cable, port, browser first; an empty picker alone does
   not prove a lock.)
2. If it appears, **dump the full 16 MB flash and keep it**:
   `esptool.py --chip esp32c3 -p /dev/ttyACM0 -b 921600 read_flash 0x0 0x1000000 x4-stock-backup.bin`
   (minutes; from Adafruit and CrossPoint `fix-bricked-xteink.md`). A backup
   from another unit may not restore this one; NVS (`0x9000`) may hold per-unit
   data (`hw_calib`).
3. Verify chip and flash identity (`esptool flash_id`) and flash only the port
   the owner names (see `AGENTS.md`).
4. Never `erase_flash`, rewrite the partition table or touch NVS without a
   backup. Flash the app only, at `0x10000`.
5. Keep a stock `update.bin` on the SD card as an SD-route rollback (secondary
   source: card root, power-cycle on USB power, Power + Up held on the X4).

**Download mode:** no source documents a verified X4 procedure. Adafruit and
CrossPoint flash through the "USB JTAG/Serial debug" port with no button. A generic C3 enters ROM
download with GPIO9 low at reset, but no exposed BOOT button is documented and locked units disable
it. Treat it as **unknown**; do not open the case to look.

**Restore, least to most invasive:** (1) `esptool write_flash 0x0
x4-stock-backup.bin`; (2) CrossPoint web installer "Revert to Official Firmware" (unlocked); (3) SD
`update.bin` or OTA unlocker (locked, CrossPoint/ CrossInk only); (4) last resort,
`docs/fix-bricked-xteink.md`: dissolve the screen adhesive with acetone (~2 h), cut one battery
wire, hold reset, clip a CH341A onto the external SPI flash, read twice and compare hashes,
`flashrom -w`. Worked in one reported case; side buttons were damaged.

**Bricking risks:** non-CrossPoint firmware on a locked unit; erasing NVS or the
partition table; firmware for another model (X4 Pro/Classic are ESP32-S3); holding GPIO13 low at
boot (battery power-off); a hang before USB CDC is up on a locked unit. Keep the first test firmware
tiny: display clear, button echo, SD list, no WiFi.

## Not verified on hardware

Nothing here has been run on a device by this project. Log on the first test (and record in
`TODO.md`): controller (SSD1677 vs UC8179/UC8279) and lock status; display + SD on one bus (clocks,
MISO handling); raw ADC per button, battery formula, USB-detect polarity, whether GPIO13 must be
driven; refresh timings, fast-refresh ghosting and full-refresh cadence; sprite polarity and
portrait rotation index; heap headroom with WiFi + 48 KB sprite; download-mode procedure
and stock restore. Siblings (X3, X4 Pro, X4 Classic) are not covered.

## Sources

* CrossPoint Reader (MIT) https://github.com/crosspoint-reader/crosspoint-reader :
  `platformio.ini`, `partitions.csv`, `README.md`, `lib/hal/HalGPIO.h` (pins),
  `lib/hal/HalGPIO.cpp`, `lib/hal/HalPowerManager.cpp` (GPIO13),
  `lib/hal/HalDisplay.cpp` (`SD_SPI_MISO 7`), `lib/GfxRenderer/GfxRenderer.cpp`
  (rotation), `docs/fix-bricked-xteink.md`
* open-x4 community SDK (MIT) https://github.com/open-x4-epaper/community-sdk :
  `libs/display/EInkDisplay/{include,src}/EInkDisplay.*`, `doc/SSD1677_GUIDE.md`,
  `libs/hardware/{InputManager,BatteryMonitor,SDCardManager}/src/*.cpp`
* FreeInk SDK https://github.com/Free-Ink/freeink-sdk :
  `libs/hardware/BoardConfig/include/BoardConfig.h` (`XTEINK_X4`),
  `libs/hardware/XteinkDetect/src/XteinkDetect.cpp`,
  `libs/display/FreeInkDisplay/src/driver/Ssd1677Driver.cpp`
* GxEPD2 (GPL-3.0) https://github.com/ZinggJM/GxEPD2 :
  `src/gdeq/GxEPD2_426_GDEQ0426T82.{h,cpp}`
* Adafruit https://learn.adafruit.com/circuitpython-on-the-xteink-x4-ereader ;
  USB-lock thread https://upd.dev/daveallie/crosspoint-reader/issues/2622 ;
  secondary https://pocketink.io/blog/flash-crosspoint-xteink-x3-x4
* Local pinned M5GFX: `lgfx/v1/panel/Panel_SSD1677.{hpp,inl}`, `firmware/.pio/libdeps/sticks3/M5GFX/src/lgfx/v1/LGFX_Sprite.{hpp,inl}`
