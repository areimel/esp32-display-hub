# NerdMiner Stick (T-Display-S3 pinout): hardware reference

Reference for the `nerdstick` board row. It was written from one unit in hand
(2026-12-23): esptool, a pin probe and the firmware that was installed on it.
**On that unit the screen, colours, both buttons, Bluetooth pairing, the
hold-at-boot bond reset and WiFi were seen working with this template.**
Typing, Improv, OTA and the web installer were not checked. See
[Not verified on hardware](#6-not-verified-on-hardware).

## 1. Which board do I have?

It is sold as a "NerdMiner" device and looks like an M5Stack Stick-S3. **It is
not one, and the `sticks3` build cannot work on it.** It has the pinout of the
LilyGO T-Display-S3, with an 8-bit parallel ST7789 panel. A genuine
T-Display-S3 may work with this build because the pinout matches, but none has
been tried.

| | This stick | M5Stack Stick-S3 |
|---|---|---|
| Battery | none: it dies when unplugged | has one |
| Flash (`esptool flash-id`) | 16 MB | 8 MB |
| Embedded PSRAM (`esptool chip-id`) | none | 8 MB |
| Display | 320x170, 8-bit parallel | 240x135, SPI |

## 2. Hardware

| Item | Value | Source |
|---|---|---|
| Chip | ESP32-S3 (QFN56), revision 0.2 | observed, esptool, 2026-12-23 |
| Cores and clock | 2 cores, 240 MHz, 40 MHz crystal | observed, esptool, 2026-12-23 |
| Radio | WiFi and BLE 5 | observed, esptool, 2026-12-23 |
| Flash | 16 MB quad (manufacturer 0xEF, device 0x4018) | observed, esptool, 2026-12-23 |
| PSRAM | none: neither octal nor quad mode finds a chip | observed, probe, 2026-12-23 |
| USB | native USB-Serial/JTAG, USB ID 303a:1001 | observed, USB ID, 2026-12-23 |
| Security | secure boot and flash encryption off | observed, esptool, 2026-12-23 |
| Display | ST7789, 170x320 (landscape 320x170), 8-bit parallel | pins from the installed firmware; working, observed 2026-12-23 |
| Buttons | GPIO 0 and GPIO 14, active low, external pull-ups | observed, probe, 2026-12-23 |
| Power button | restarts the device; it did not show up on any probed GPIO, so the template cannot read it | observed, probe, 2026-12-23 |
| Touch, motion sensor | no I2C device answered on GPIO 17/18 or 43/44 | observed, probe, 2026-12-23 |
| Battery | none: it dies when unplugged, and GPIO 4 (the T-Display-S3 battery pin) floats | observed by the user; probe |

### Partition table

The original NerdMiner firmware was **not** on this unit when it was scanned
and was not backed up, so the stock partition table is unknown. The table of
the app that was installed (the user's own build, not stock) was: nvs at
0x9000, phy_init at 0xe000, factory at 0x10000 (4 MB), spiffs at 0x410000 and
coredump at 0xfe0000.

The `nerdstick` env uses `default_16MB.csv`. Flashing it replaces the
partition table on the device.

## 3. Pin table

The pins were read from firmware that was installed on the unit and drove its
screen; the user confirmed that picture was correct. The 170x320 window, x
offset 35 and controller memory width 240 are the T-Display-S3's published
values, not read from the device. The `nerdstick` row in
[boards/boards.yaml](../../boards/boards.yaml) holds the same values.

| Function | GPIO | Notes |
|---|---|---|
| LCD D0-D7 | 39, 40, 41, 42, 45, 46, 47, 48 | 8-bit parallel data |
| LCD WR | 8 | |
| LCD RD | 9 | |
| LCD DC | 7 | |
| LCD CS | 6 | |
| LCD RST | 5 | |
| Backlight | 38 | active high |
| Panel power | 15 | active high; driven on before the panel is initialised |
| Button 0 | 0 | also BOOT, a strapping pin; the lower button with the buttons on the right |
| Button 1 | 14 | the upper button with the buttons on the right |

Text is upright with the two buttons on the right (`rotation: 1`). GPIO 0 is
the BOOT strapping pin, so holding it during a reset should enter download mode
(not tried). To clear Bluetooth bonds, press the power button to restart, let go,
then hold both buttons for 3 s ([getting started](../getting-started.md#4-use-the-default-app)).

The board has no PSRAM, so the display canvas is 8-bit colour.

### Observed panel settings (2026-12-23)

- **Colour order:** with `bgr: false` orange showed as blue, so the row sets
  `bgr: true`. `invert: true`, the window and the 16 MHz bus clock gave a
  complete, stable picture.
- **Backlight:** at the default `display.brightness: 64` the panel looked dim.
  `backlight.offset: 192` lifts the low end of the range for this board only (0 and
  96 still looked dim). The cost is that `display.brightness` has little effect
  here: by calculation 1 gives about 76% duty, 64 about 82% and 255 100%. Lower
  the offset if you want a dimmer screen.

## 4. Backup and restore (do this first)

A backup is the only way to get back what was on the device. It includes saved
settings, which may hold WiFi credentials, so keep it outside the repo.

1. Identify the port and check the chip (`pio device list`, then
   `esptool --port <port> flash-id`). Expect ESP32-S3 and 16 MB of flash. Close
   any serial monitor.
2. Read the whole flash (about 2 minutes over native USB):

   ```sh
   esptool --port <port> -b 921600 read-flash 0x0 0x1000000 nerdstick_full.bin
   sha256sum nerdstick_full.bin     # record this hash next to the file
   ```

3. Check that the file is 16,777,216 bytes (0x1000000).

To return the device to what it was, write the full image back:

```sh
esptool --port <port> write-flash 0x0 nerdstick_full.bin
```

## 5. Build and flash the template

```sh
.venv/bin/pio run -e nerdstick
.venv/bin/pio run -e nerdstick -t upload
```

A normal `-t upload` writes the bootloader, partition table and app; the backup
in section 4 is what makes that reversible. The row has `installer: true`, so
the web installer offers this board. A new install there offers to erase the
flash, so take the backup first.

The env is `esp32-s3-devkitc-1` with `default_16MB.csv`, 16 MB flash, USB CDC
on boot and M5GFX.

### Desk clock

`nerdstick-clock` builds the
[desk clock example](../../examples/desk-clock/README.md) for this board; its
controls, hardware status and the way back to the default app are described
there.

## 6. Not verified on hardware

Pending, and recorded in [TODO.md](../../TODO.md#nerdminer-stick-nerdstick):

- Typing over Bluetooth, and single, double and long presses.
- Improv Serial provisioning, OTA and the web installer flow.
- GPIO 0 held during reset entering download mode.
- Writing the flash backup back.
- A genuine LilyGO T-Display-S3 with this build.
- Improv and OTA in the desk clock.

A simulated screen is not a display result.
