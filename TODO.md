# Remaining physical checks

Every checklist item below is pending. The firmware compiles for every env and
the host tests pass, which says nothing about pairing, display, buttons, WiFi,
OTA or battery. The only observation so far is recorded under
[Observed](#observed). Mark an item done only with a date, the board, the
firmware version and who observed it. Never claim battery life.

Before any flashing: run `.venv/bin/pio device list`, confirm the chip and flash
size match the env, and close serial monitors. Port names are examples.

## Observed

- 2026-11-23, M5Stack Stick-S3 (ESP32-S3-PICO-1, 8 MB flash, 8 MB PSRAM), env
  `sticks3`, build `v0.1.0-29-gcfbe729`, observed by Claude over USB serial:
  the default app boots and prints its version, `M5Stack Stick-S3 (2 buttons)`,
  `BLE advertising: ESP32 Starter`, a battery reading, an Improv state frame
  and `wifi: no credentials`. It also printed the boot error
  `STA connect failed! 0x300a: ESP_ERR_WIFI_SSID`. Later firmware no longer
  attempts a connection without credentials.
- 2026-11-23, same device, env `sticks3`, build `v0.1.0-40-g65c8496`, observed
  by Claude over USB serial: the `ESP_ERR_WIFI_SSID` boot error is gone. In 2 of
  9 USB resets M5GFX autodetect reported board id 155 (M5StampS3Mini) instead of
  the Stick-S3.
- 2026-11-23, same device, the following commit (board-detection retry),
  observed by Claude over USB serial across 12 USB resets: 11 detected the
  Stick-S3 first time; 1 misdetected, restarted once and then detected it
  (`Stick-S3 detected after 1 restart(s)`). Whether a cold power-on misdetects
  is not yet observed.
- 2026-11-23, same device, env `sticks3-macro`, build `v0.1.0-41-g73e075d`,
  observed by Claude over USB serial: the macro example boots and prints
  `Stick-S3 Macro ... on M5Stack Stick-S3, profiles=4`,
  `BLE advertising: Stick-S3 Macro`, `Active profile 1: CLAUDE` and a battery
  reading.

- 2026-12-21, NM-TV-154 (`nmtv`), stock firmware NMMiner v1.8.26, observed by
  Claude with esptool over USB serial (no template firmware flashed): ESP32-D0WD-V3
  rev 3.1, 4 MB flash, CH340 USB serial. Panel, backlight, touch and the rest
  of the pinout are not observed.

- 2026-12-21, NM-TV-154 (`nmtv`), ESP32-D0WD-V3, firmware built from commit
  5d6c80f and later on `feat/nmtv-desk-clock`, observed by the user looking at
  the device and by Claude over USB serial. Desk clock (`nmtv-clock`): boots
  and logs version and board label; WiFi connects with dev credentials from
  `secrets.yaml`; NTP time syncs; the Open-Meteo fetch returns HTTP 200 and
  parses (after freeing the frame buffer during the HTTPS fetch on this
  no-PSRAM board, and requesting HTTP/1.0 to avoid chunked replies). The screen
  is upright with correct colours once `bgr: true` is set (`bgr: false` showed
  orange as blue; `invert: true` is right). Touch pad IO32: idle `touchRead`
  about 1880, a finger about 1430 to 1470 (-23%); the press threshold is now
  12%. The user confirmed tap = next face, double tap = previous, the long
  press actions (12/24 h toggle, brightness on About, weather refresh) and all
  seven faces. Default app (`nmtv`): boots, logs
  `ESP32 Starter ... on NMTech NM-TV-154 (ST7789) (1 buttons)`, WiFi connects.
  Not observed: BLE pairing or typing, hold-at-boot bond reset, Improv
  provisioning from the web installer, OTA, the web installer flow itself,
  the IO39 `VN` net, power draw. The panel worked at the configured 40 MHz.

- 2026-12-23, NerdMiner Stick (`nerdstick`), observed by Claude with esptool
  and the USB ID (no template firmware involved): ESP32-S3 (QFN56) rev 0.2,
  16 MB quad flash (0xEF/0x4018), no embedded PSRAM reported, native
  USB-Serial/JTAG (303a:1001), secure boot and flash encryption off. The
  installed app was the user's own `claude-desktop-buddy` build, not NerdMiner;
  the user confirmed its picture was correct and that the device has no
  battery. The stock firmware and partition table are unknown.

- 2026-12-23, same NerdMiner Stick, observed by the user looking at the device
  and by Claude over USB serial. A throwaway pin probe found no PSRAM in octal or
  quad mode, no I2C device on GPIO 17/18 or 43/44, external pull-ups on GPIO 0
  and 14, and a floating GPIO 4. Pressing the buttons moved GPIO 14 (upper) and
  GPIO 0 (lower); the power button restarted the chip. Default app
  (`nerdstick`, commit 9c91760 plus the panel changes that followed it): boots, logs
  `ESP32 Starter ... on NerdMiner Stick (T-Display-S3 pinout) (2 buttons)`,
  WiFi connects with dev credentials and a phone pairs over Bluetooth. The
  picture is upright and complete; `bgr: false` showed orange as blue, `bgr: true`
  and `invert: true` are right. The backlight looked dim with `offset` 0 and 96
  and good with 192. The 3 s hold at boot cleared the bonds. Not observed: typing on a
  host, Improv, OTA, the web installer flow, restoring the backup.

- 2026-12-23, same NerdMiner Stick, desk clock (`nerdstick-clock`, built on
  `feat/nerdstick-desk-clock`), observed by Claude over USB serial: boots,
  connects to WiFi with dev credentials, gets its first NTP sync and fetches
  weather (HTTP 200, parsed). Observed by the user (build a3dfce2): all seven screens look
  right, lower = next, upper = previous, holding either runs the screen's action, and the
  last screen and 24 h choice survive a restart. Not observed: Improv, OTA, a failed fetch.

Except where an entry above says otherwise, display, pairing, typing, buttons,
gestures, the picker, bond reset, Improv
provisioning, OTA and all other boards remain pending.

## All boards

- [ ] USB upload with `pio run -e <env> -t upload` keeps bonds and WiFi settings.
- [ ] Serial log prints the project name, version and button count at boot and
  never blocks without a host attached.
- [ ] Bluetooth: pairs as `ble.name`, a configured button types its combo on the
  host, and input while disconnected is discarded without replay.
- [ ] Hold-at-boot clears bonds (times in [docs/getting-started.md](docs/getting-started.md)); the host
  must forget and re-pair afterwards. On the GPIO boards, BOOT pressed within
  about 1 s after reset starts the hold, and BOOT held during reset still
  enters download mode. A boot without a hold continues about 1 s later.
- [ ] WiFi provisioning with Improv Serial from the web installer and from a
  serial client: success persists across reboot, a wrong password leaves the
  previous credentials working, and the 15 s timeout reports failure.
- [ ] Dev WiFi credentials from `secrets.yaml` are used only when none are stored,
  and never overwrite Improv-provisioned credentials (they stay in RAM).
- [ ] With no credentials at all, boot no longer logs `ESP_ERR_WIFI_SSID`; with
  stored credentials, the status shows WiFi connecting while disconnected and
  the 10 s retry reconnects after a drop.
- [ ] The STA hostname on the network (DHCP / router list) is `wifi.hostname`.
- [ ] After Improv provisioning the installer offers no dead "Visit device" link.
- [ ] Browser install from a packaged release: normal install keeps bonds and
  WiFi settings; choosing erase removes them; Improv prompt appears when
  `wifi.enabled` is true.
- [ ] OTA (development build with `ota_password`): upload over `espota` works,
  wrong password is rejected, a key held when the transfer starts is released
  on the host, `OTA UPDATING` shows on the display, and the device resumes
  normal input after a failed transfer.
- [ ] Release build confirmed to have OTA off.

## `sticks3` (M5Stack Stick-S3)

- [ ] Both buttons map to the configured combos for single, double and long press.
- [ ] Display: splash, status screen (Bluetooth, WiFi with IP, battery, last
  action), bond-hold screen and brightness setting render correctly.
- [ ] Battery percentage and charging indicator are plausible.
- [ ] Status LED behavior, if the hardware has one, matches `BOARD_LED_PIN`.
- [ ] Browser install works end to end on this board.

## `esp32s3` (DevKitC-1)

- [ ] BOOT button (GPIO 0) is read as button 0 and does not interfere with boot.
- [ ] RGB status LED on GPIO 48 blinks on a sent action.
- [ ] Flash and RAM headroom is acceptable with OTA on.

## `esp32c3` (DevKitM-1)

- [ ] Compile-verified only. BOOT button (GPIO 9) and RGB LED (GPIO 8) work.
- [ ] A build with OTA on boots and completes an OTA update. With the default
  config the OTA image does not fit the app partition (measured, see
  [docs/boards.md](docs/boards.md#memory)); drop a module first.
- [ ] Bluetooth and WiFi coexist stably.

## `esp32` (classic DevKit)

- [ ] Compile-verified only. BOOT button (GPIO 0) and plain LED (GPIO 2) work.
- [ ] Browser install writes the bootloader at 0x1000 and the board boots.
- [ ] Bluetooth and WiFi coexist stably on the nearly full app partition (see [docs/boards.md](docs/boards.md#memory)).

## CYD boards (`cyd`, `cyd2usb`, `cydusbc`, `jc2432w328`)

Compile-verified only; pins, panel settings and calibration come from research
([docs/hardware/cyd.md](docs/hardware/cyd.md)). Do the list once per variant.

- [ ] Identify the model from the print on the back (`cydusbc` is a guess at an
  ESP32-2432S028Rv2) and confirm the panel controller.
- [ ] Picture orientation is correct (`rotation`, `panel.rotation`).
- [ ] Colours are correct: adjust `panel.invert` and `panel.bgr` if negative or
  red and blue are swapped.
- [ ] Touch orientation and calibration match what is drawn; tune
  `touch.calibration`. Raw coordinates from `board::touch()` look right.
- [ ] The left and right touch zones act as buttons 0 and 1 for single, double
  and long press, and holding the left zone for 5 s at boot clears bonds.
- [ ] Touch still reads correctly with `sd.enabled: true` and a card mounted (the
  XPT2046 is bit-banged so the SD card can have the second SPI host).
- [ ] Backlight turns on and the brightness setting has an effect.
- [ ] LED: only the red channel (pin 4, active low) is driven; check whether
  the other channels (pins 16, 17) glow.
- [ ] SD: with `sd.enabled: true`, `storage::begin()` mounts a card and
  read, write and list work, with the display still drawing.
- [ ] The 76.8 KB 8-bit canvas allocates next to BLE and WiFi on the classic
  ESP32, and Bluetooth stays stable.
- [ ] `cyd2usb`: USB-C reportedly will not power from a C-to-C cable; confirm
  an A-to-C cable works.
- [ ] `jc2432w328`: the CST816S touch works with no interrupt pin.

## `stopwatch` (M5Stack StopWatch)

Compile-verified only ([docs/hardware/m5-stopwatch.md](docs/hardware/m5-stopwatch.md)).

- [ ] Record the hardware revision and touch chip (CST820 for v1.0 and v1.0.1;
  a CST9217 unit is not detected by M5GFX 0.2.36).
- [ ] M5GFX detects the board first time and after reset; note any retries.
- [ ] PSRAM is present and the 16-bit canvas is allocated in it.
- [ ] 466x466 renders correctly inside the round panel; judge the text size
  (about 8 px tall at scale 1).
- [ ] BtnA and BtnB map to buttons 0 and 1.
- [ ] Touch coordinates from `board::touch()` are correct after rotation.
- [ ] Battery reading and charging indicator are plausible.
- [ ] BLE is available (M5Stack does not list it) and pairs.
- [ ] Rotation is right for the case; some v1.0 units have a BAT pad that is
  really 5 V in, so check before wiring anything.

## `x4` (XTEINK X4)

Compile-verified only ([docs/hardware/xteink-x4.md](docs/hardware/xteink-x4.md)).
Not in the web installer.

- [ ] BEFORE flashing: check the USB lock status, then take a full 16 MB
  backup, then flash only the app at `0x10000`. Never use
  `pio run -e x4 -t upload`, never erase, never touch NVS.
- [ ] Controller identity: SSD1677 (or a UC8179 unit, which stays blank).
- [ ] The log shows no BUSY timeouts.
- [ ] Orientation and polarity (black on white) are correct.
- [ ] Ghosting is acceptable; tune `kFullEvery` (20).
- [ ] Raw ADC value per button against the thresholds; all six ladder buttons
  decode and none sticks.
- [ ] Power button works, including the power latch and wake.
- [ ] Battery reading is plausible; USB detect works.
- [ ] SD works with `sd.enabled: true` while the display shares the bus.
- [ ] Heap headroom with BLE and WiFi on after the 48 KB canvas.
- [ ] USB CDC still answers after a reset.

## NM-TV-154 (`nmtv`)

Desk clock screen, colours, touch and network features observed on one unit on
2026-12-21 (see Observed above); Bluetooth, Improv, OTA and the web installer
flow are pending ([docs/hardware/nmtv.md](docs/hardware/nmtv.md)). The row is in
the web installer (`installer: true`).

- [ ] BEFORE flashing: take the full 4 MB backup and record its sha256
  (procedure in [docs/hardware/nmtv.md](docs/hardware/nmtv.md#4-backup-and-restore-do-this-first)).
  The stock firmware is licensed to the device and flashing removes it.
- [x] 2026-12-21, NM-TV-154, observed by the user and Claude: panel colours and orientation are correct
  (`bgr: true`, `invert: true`, rotation 0).
- [x] 2026-12-21, NM-TV-154, observed by the user and Claude: backlight (IO19) turns on with active-low polarity and brightness has an effect (brightness cycle on About).
- [x] 2026-12-21, NM-TV-154, observed by the user and Claude: panel power (IO21, active low) is on before the panel initialises.
- [x] 2026-12-21, NM-TV-154, observed by the user and Claude: the panel works at 40 MHz (long-run stability not measured).
- [x] 2026-12-21, NM-TV-154, observed by the user and Claude: touch pad on IO32: raw reading and baseline are sensible; single tap,
  double tap and long press produce the expected actions, (a false press at boot
  was not specifically checked).
- [x] 2026-12-21, NM-TV-154, observed by the user and Claude: desk clock screens, each in tap order: big digital, analog, word clock,
  binary and bars, weather, status, about. Long press on each screen does its
  action (12/24 h toggle, weather refresh, brightness cycle).
- [ ] The last screen and the 12/24 h choice are remembered across a reboot.
- [x] 2026-12-21, NM-TV-154, observed by the user and Claude: NTP sync sets the time (the "SYNCING" state and the POSIX timezone offset were not
  checked separately).
- [x] 2026-12-21, NM-TV-154, observed by the user and Claude: weather fetch works with `weather_lat` and `weather_lon` from
  `secrets.yaml` (HTTP 200 and parse observed; the stale-data age after a failed
  fetch was not checked).
- [ ] Improv Serial provisioning stores WiFi credentials and the clock reconnects after a reboot.
- [ ] OTA upload works in a development build (`ota_password` in `secrets.yaml`).
- [x] 2026-12-21, NM-TV-154, observed by Claude over USB serial: the default `nmtv` app boots and prints its version and button count.
- [x] 2026-12-21: screen and touch confirmed, so `installer: true` is set in
  `boards/boards.yaml`. Still pending: a real packaged install through the web
  installer, and a restore of the NMMiner backup.

## NerdMiner Stick (`nerdstick`)

Reference: [docs/hardware/nerdstick.md](docs/hardware/nerdstick.md).

- [x] 2026-12-23: full 16 MB backup taken outside the repo and verified against
  the flash before the first write.
- [x] 2026-12-23: the default app boots and prints its version and 2 buttons.
- [x] 2026-12-23: picture upright and complete; colours correct with `bgr: true`.
- [x] 2026-12-23: GPIO 14 is the upper button and GPIO 0 the lower one, with the
  buttons on the right.
- [x] 2026-12-23: holding both buttons for 3 s at boot clears bonds.
- [x] 2026-12-23: Bluetooth pairs with a phone; WiFi connects with dev credentials.
- [x] 2026-12-23: the power button restarts the device.
- [ ] A button types its combo on a computer; single, double and long press work.
- [ ] GPIO 0 held during reset enters download mode.
- [ ] Improv Serial provisioning persists across a reboot.
- [ ] OTA upload works in a development build.
- [ ] A real web install (`installer: true` is set), and a restore of the backup.
- [x] 2026-12-23: desk clock (`nerdstick-clock`) boots, connects to WiFi with dev
  credentials, syncs NTP and fetches weather (USB serial).
- [x] 2026-12-23: desk clock: the seven screens look right on the panel.
- [x] 2026-12-23: desk clock: the lower button goes to the next screen and the upper to the
  previous one.
- [x] 2026-12-23: desk clock: holding either button runs the screen's action.
- [x] 2026-12-23: desk clock: the last screen and the 12/24 h choice are remembered across a
  restart.
- [ ] Desk clock: Improv Serial provisioning.
- [ ] Desk clock: OTA upload in a development build.

## `sticks3-macro` (macro clicker example)

- [ ] Physical acceptance list in
  [examples/macro-clicker/README.md](examples/macro-clicker/README.md) (pending
  from that example).

## Site

- [ ] Rendered site checked on desktop and phone widths with a real packaged
  release, in light and dark mode.
- [ ] Release workflow run on a real tag: assets attached, Pages deployed.

## Known limitations

- Pin assignments for the GPIO boards come from standard layouts and have not
  been checked against hardware. The CYD, StopWatch and X4 values come from
  research and are likewise unchecked.
- Release and CI builds have no OTA; OTA exists only for development builds.
- No OTA rollback.
- No battery-life measurement exists.

## Template follow-ups

- Interactive SDL sim window (needs `libsdl2-dev`); see
  [docs/hardware/simulation.md](docs/hardware/simulation.md).
- Wokwi whole-firmware simulation (needs an account; deferred).
- Bump to M5GFX and M5Unified 0.3.x for the StopWatch's newer touch chip; build
  every env, as it changes rotation on every board.
- Drive the CYD's extra LED channels (needs a board-table key).
- Larger type on dense round panels such as the 466x466 StopWatch.
- X4 units with a UC8179 controller.
- The 3248S035 and ESP32-S3 CYD variants.
