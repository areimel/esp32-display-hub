# Remaining physical checks

Every unticked item below is pending. The firmware compiles for every env and
the host tests pass, which says nothing about pairing, display, buttons, WiFi,
OTA or battery. The only observations so far are recorded under
[Observed](#observed). Mark an item done only with a date, the board, the
firmware version and who observed it. Never claim battery life.

The Display Hub client (`firmware/lib/hub`) has been paired and used with the
app on one NerdMiner Stick, in initial testing. On every other board it is
pending.

Before any flashing: run `.venv/bin/pio device list` in `firmware/`, confirm the
chip and flash size match the env, and close serial monitors. Port names are
examples.

## Observed

Entries marked "(former ESP32 Starter firmware)" were made with the template
firmware that Display Hub replaced. That firmware had Bluetooth LE HID, a macro
example and a generic key-combo app; that code is gone from the tree. The
entries stay as history. Only the display, WiFi, serial and hardware parts of
them still describe current firmware.

- 2026-11-23, M5Stack Stick-S3 (ESP32-S3-PICO-1, 8 MB flash, 8 MB PSRAM), env
  `sticks3`, build `v0.1.0-29-gcfbe729` (former ESP32 Starter firmware),
  observed by Claude over USB serial: the default app boots and prints its
  version, `M5Stack Stick-S3 (2 buttons)`, `BLE advertising: ESP32 Starter`, a
  battery reading, an Improv state frame and `wifi: no credentials`. It also
  printed the boot error `STA connect failed! 0x300a: ESP_ERR_WIFI_SSID`. Later
  firmware no longer attempts a connection without credentials.
- 2026-11-23, same device, env `sticks3`, build `v0.1.0-40-g65c8496` (former
  ESP32 Starter firmware), observed by Claude over USB serial: the
  `ESP_ERR_WIFI_SSID` boot error is gone. In 2 of 9 USB resets M5GFX autodetect
  reported board id 155 (M5StampS3Mini) instead of the Stick-S3.
- 2026-11-23, same device, the following commit (board-detection retry)
  (former ESP32 Starter firmware), observed by Claude over USB serial across 12
  USB resets: 11 detected the Stick-S3 first time; 1 misdetected, restarted once
  and then detected it (`Stick-S3 detected after 1 restart(s)`). Whether a cold
  power-on misdetects is not yet observed.
- 2026-11-23, same device, env `sticks3-macro` (macro example, env since
  removed), build `v0.1.0-41-g73e075d`, observed by Claude over USB serial: the
  macro example boots and prints `Stick-S3 Macro ... on M5Stack Stick-S3,
  profiles=4`, `BLE advertising: Stick-S3 Macro`, `Active profile 1: CLAUDE` and
  a battery reading.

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
  seven faces. Default app (`nmtv`, former ESP32 Starter firmware): boots, logs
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
  GPIO 0 (lower); the power button restarted the chip. Default app (`nerdstick`,
  commit 9c91760 plus the panel changes that followed it; former ESP32 Starter
  firmware): boots, logs `ESP32 Starter ... on NerdMiner Stick (T-Display-S3
  pinout) (2 buttons)`, WiFi connects with dev credentials and a phone pairs
  over Bluetooth. The picture is upright and complete; `bgr: false` showed
  orange as blue, `bgr: true` and `invert: true` are right. The backlight looked
  dim with `offset` 0 and 96 and good with 192. The 3 s hold at boot cleared the
  bonds. Not observed: typing on a host, Improv, OTA, the web installer flow,
  restoring the backup.

- 2026-12-27, the NM-TV-154 from 2026-12-21, Display Hub firmware (`nmtv`, build
  66f98ff), observed by Claude over USB serial: flashed over the desk clock,
  boots, prints `Display Hub 66f98ff on NMTech NM-TV-154 (ST7789) (1 buttons)`,
  `wifi: no credentials; provision via Improv` and `hub: ... port 7780, not
  paired`. Not observed yet: the picture, WiFi, pairing, frames, touch pad.

- 2026-12-23, same NerdMiner Stick, desk clock (`nerdstick-clock`, built on
  `feat/nerdstick-desk-clock`), observed by Claude over USB serial: boots,
  connects to WiFi with dev credentials, gets its first NTP sync and fetches
  weather (HTTP 200, parsed). Observed by the user (build a3dfce2): all seven
  screens look right, lower = next, upper = previous, holding either runs the
  screen's action, and the last screen and 24 h choice survive a restart. Not
  observed: Improv, OTA, a failed fetch.

- 2026-12-23, same NerdMiner Stick, Display Hub firmware (`nerdstick`, build
  225abfd), observed by Claude over USB serial: the partition table matched the
  one already on the device, the upload verified, and the firmware boots, logs
  `Display Hub 225abfd on NerdMiner Stick (T-Display-S3 pinout) (2 buttons)`,
  `wifi: no credentials; provision via Improv` and `hub: ... port 7780, not
  paired`, with 105336 bytes of heap free (largest block 64500). Not observed:
  the picture, WiFi, pairing, frames, buttons.

- 2026-12-23, same NerdMiner Stick, Display Hub firmware (`nerdstick`, build
  a682664): the user paired it with the desktop app and reported after initial
  testing that it "looks and works good". The app's library holds it as a
  320x170 colour display with a three-item playlist. The build has no dev
  credentials, so its WiFi came from Improv setup over USB. Not reported
  separately: each button and gesture, brightness, long running.
- 2026-12-23, same device and build, observed by Claude over USB serial: after a
  restart the pairing was kept but the log said `wifi: no credentials`. The
  WiFi details had not been saved, although the firmware logs that they are.
  Build f2bb1b2 keeps them in the firmware's own settings; it boots and is still
  paired. That WiFi now survives a restart is not yet observed.

- 2026-12-27, same NM-TV-154, Display Hub firmware (`nmtv`, build 0ba658d): put on WiFi
  with `dhub wifi setup`, and connected again after a restart, observed by Claude over USB
  serial. The user paired it and reported that the C-3551 clock screen works well.
- 2026-12-27, same NM-TV-154, build 5263171 (WiFi written with the firmware), observed by
  Claude through `dhub`, USB serial and a read of the flash: `dhub firmware flash --erase`
  with a saved network took 38 s, the board joined, the handover sector was wiped, and WiFi
  came back after a restart. The user paired it again. Two installs without erase kept the
  pairing. An install with a wrong password was reported as installed but not on WiFi, and
  `dhub wifi setup` then joined without a new install. Not observed: this on any other
  board, the app's install form on a real board, a power cut during the import, backups.

Except where an entry above says otherwise, display, pairing, buttons,
gestures, Improv provisioning, OTA, the hub client and all other boards remain
pending.

## All boards

Firmware checks (the default app and its WiFi):

- [ ] USB upload with `pio run -e <env> -t upload` keeps the WiFi settings.
- [ ] Serial log prints the project name, version and board at boot and never
  blocks without a host attached.
- [ ] Button gestures (single, double, long) appear in the serial log on each
  button the board has.
- [ ] Dev WiFi credentials from `secrets.yaml` are used only when none are stored,
  and never overwrite Improv-provisioned credentials (they stay in RAM).
- [ ] WiFi provisioning with Improv Serial from the web installer and from a
  serial client: success persists across reboot, a wrong password leaves the
  previous credentials working, and the 15 s timeout reports failure.
- [ ] With no credentials at all, the device makes no connection attempt and
  shows that it is waiting; with stored or dev credentials, the status shows
  WiFi connecting while disconnected and the 10 s retry reconnects after a drop.
- [ ] The STA hostname on the network (DHCP / router list) is `wifi.hostname`.
- [ ] After Improv provisioning the installer offers no dead "Visit device" link.
- [ ] Browser install from a packaged release: normal install keeps WiFi
  settings; choosing erase removes them; Improv prompt appears when
  `wifi.enabled` is true.
- [ ] OTA (development build with `ota_password`): upload over `espota` works,
  wrong password is rejected, `OTA UPDATING` shows on the display, and the device
  resumes normal input after a failed transfer.
- [ ] Release build confirmed to have OTA off.

Hub client (`firmware/lib/hub`; see
[docs/protocol.md](docs/protocol.md)):

- [ ] The display advertises `_displayhub._tcp` on port 7780 with `id=<mac>` and
  the app finds it under **Found on your network**.
- [ ] Pairing: the display shows a six-digit code, the app accepts it, and
  `paired` is followed by `ready`.
- [ ] A wrong code is denied; the third wrong code or 60 s ends the attempt; a
  new `pair` shows a new code.
- [ ] A paired display refuses `pair` with `denied: paired`.
- [ ] Reconnect with `auth` and the stored token works after a reboot of either side.
- [ ] A picture from the app is complete after a reconnect, and `shown` comes
  back once the last strip is on the panel.
- [ ] The display keeps its last picture when the app disconnects.
- [ ] Unpair from the app: the display forgets its token and keeps its picture.
- [ ] Button presses reach the app as `button` messages.

## `sticks3` (M5Stack Stick-S3)

- [ ] Both buttons log their gestures on serial.
- [ ] Display: splash and status screen (WiFi with IP, battery, last action)
  render correctly.
- [ ] Battery percentage and charging indicator are plausible.
- [ ] Status LED behaviour, if the hardware has one, matches the board row.
- [ ] Browser install works end to end on this board.
- [ ] Hub client: pairs with the app; a playlist screen fills the 240x135 panel
  upright; both buttons arrive at the app.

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
- [ ] Rotation is right for the case; some v1.0 units have a BAT pad that is
  really 5 V in, so check before wiring anything.
- [ ] Hub client: pairs with the app; a screen draws inside the inscribed square
  of the round panel; both buttons arrive at the app.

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
- [ ] The left and right touch zones log single, double and long presses as
  buttons 0 and 1.
- [ ] Touch still reads correctly with `sd.enabled: true` and a card mounted (the
  XPT2046 is bit-banged so the SD card can have the second SPI host).
- [ ] Backlight turns on and the brightness setting has an effect.
- [ ] LED: only the red channel (pin 4, active low) is driven; check whether
  the other channels (pins 16, 17) glow.
- [ ] SD: with `sd.enabled: true`, `storage::begin()` mounts a card and
  read, write and list work, with the display still drawing.
- [ ] The 76.8 KB 8-bit canvas allocates next to WiFi on the classic ESP32, and
  the device stays stable.
- [ ] `cyd2usb`: USB-C reportedly will not power from a C-to-C cable; confirm
  an A-to-C cable works.
- [ ] `jc2432w328`: the CST816S touch works with no interrupt pin.
- [ ] Hub client, per variant: pairs with the app; a screen fills the 320x240
  panel with the right orientation and colours; both touch zones arrive at the app.

## `x4` (XTEINK X4)

Compile-verified only ([docs/hardware/xteink-x4.md](docs/hardware/xteink-x4.md)).
Not in the web installer. Build-only: nothing has run on it.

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
- [ ] Heap headroom with WiFi on after the 48 KB canvas.
- [ ] USB CDC still answers after a reset.
- [ ] Hub client, mono panel: `mono1` strips from the app draw upright and
  complete; a `shown` after the last strip.

## NM-TV-154 (`nmtv`)

Desk clock screen, colours, touch and network features observed on one unit on
2026-12-21 (see Observed above); Improv, OTA and the web installer flow are
pending ([docs/hardware/nmtv.md](docs/hardware/nmtv.md)). The row is in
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
- [x] 2026-12-21, NM-TV-154, observed by Claude over USB serial: the default `nmtv` app boots and prints its version and button count (former ESP32 Starter firmware).
- [x] 2026-12-21: screen and touch confirmed, so `installer: true` is set in
  `firmware/boards/boards.yaml`. Still pending: a real packaged install through the web
  installer, and a restore of the NMMiner backup.
- [ ] Hub client: pairs with the app; a playlist screen fills the 240x240 panel
  with the right colours; the touch pad arrives at the app as a button press.
- [ ] Hub client: the C-3551 face redraws every second without flicker or falling behind.
- [ ] Hub client: World Time v1 and v2 are readable at 240x240 and redraw every second without flicker or falling behind.
- [ ] Hub client: with world time on, the city, its time and the lit zone change every 10 seconds.

## NerdMiner Stick (`nerdstick`)

Reference: [docs/hardware/nerdstick.md](docs/hardware/nerdstick.md).

- [x] 2026-12-23: full 16 MB backup taken outside the repo and verified against
  the flash before the first write.
- [x] 2026-12-23: the default app boots and prints its version and 2 buttons (former ESP32 Starter firmware).
- [x] 2026-12-23: picture upright and complete; colours correct with `bgr: true`.
- [x] 2026-12-23: GPIO 14 is the upper button and GPIO 0 the lower one, with the
  buttons on the right.
- [x] 2026-12-23: holding both buttons for 3 s at boot cleared the bonds (former
  ESP32 Starter firmware; the default app has no bond reset now).
- [x] 2026-12-23: a phone paired over Bluetooth and WiFi connected with dev credentials (former ESP32 Starter firmware).
- [x] 2026-12-23: the power button restarts the device.
- [ ] Single, double and long press on each button are logged on serial.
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
- [x] 2026-12-23: hub firmware boots and starts its server (USB serial, build 225abfd).
- [ ] Hub client: after a picture was shown, unpairing and pairing again still shows
  the code (the canvas must fit in memory again; the log says `heap too low for a
  screen` if not). Check this on a CYD too, which has the least room.
- [x] 2026-12-23: hub client: WiFi set up over USB, paired with the app, and a
  playlist looks and works well in initial testing (user, build a682664).
- [ ] Hub client: WiFi details survive a restart (lost in a682664, fixed in
  f2bb1b2; set WiFi up once more, then unplug the stick and plug it in again).
- [ ] Hub client: single and double press on each button do what the app says,
  checked one by one.

## Desktop app and hub client (software, not hardware)

- [x] 2026-12-23: a real display pairs with the app (NerdMiner Stick, user).
- [ ] Set up a new display over USB (Improv Serial) from the app's Devices page,
  on each board that has the default firmware.
- [ ] The packaged Linux `.deb` (`pnpm dist`) installs and starts on a clean machine.
- [ ] The tray keeps the app running after its window is closed, on each platform.
- [ ] The Android preview runs on a device (sample data only; no display control).
- [ ] GNOME Wayland, real desktop: dragging the window by the title bar, double-click to
  maximize, edge resizing, snapping and the window shadow.
- [ ] Keyboard shortcuts on a Wayland desktop: Ctrl+W, Ctrl+M, Ctrl+Q, Ctrl+plus, Ctrl+minus,
  Ctrl+0 and F11. (All but Ctrl+M worked under nested X11 on 2026-12-27.)
- [ ] macOS: the native traffic lights over the title bar (`hiddenInset`).
- [ ] The mobile shell in light mode on a device: the status bar icons follow the theme. The splash
  stays dark.

## Board setup and `dhub` on hardware

The software paths (`apps/desktop/tests`, and the e2e specs against a fake
board) have not been run on a real board. Mark an item only with a date, the
board, the build, the screen or command used, and who saw it.

For each board the app or `dhub` installs (`sticks3`, `stopwatch`, `cyd`,
`cyd2usb`, `cydusbc`, `jc2432w328`, `nmtv`, `nerdstick`):

- [ ] Devices, Set up a new display: the board's USB port is listed while the
  board is plugged in, and no port is chosen until the person picks one.
- [ ] Choosing a board with the wrong chip is refused before the first write,
  and the board is unchanged.
- [ ] Install with the default backup: a file named with the board's MAC appears
  in `backups/` in the data folder, its size equals the board's flash, and a
  second run does not overwrite it.
- [ ] Swap boards on the same port after listing and before install: the install
  is refused and the board is unchanged.
- [ ] Install with erase: the warning appears first, and WiFi and pairing are
  gone afterwards.
- [ ] Install without erase: WiFi and pairing survive. The NVS partition is not
  written.
- [ ] The board boots after the install and logs its version.
- [ ] WiFi from the app's install form: a saved network joins, and so does a typed one,
  which is saved before the install when Remember is ticked.
- [x] 2026-12-27, `nmtv`, build 5263171, observed by Claude: `dhub firmware flash` with a
  saved network exits 0 with the board on WiFi, with and without `--erase`; without it,
  the pairing survives. After a wrong password, `dhub wifi setup` joins.
- [ ] The same on a board with built-in USB (`nerdstick`, `sticks3`, `stopwatch`), which
  leaves the port for a moment when it restarts.
- [ ] `dhub firmware cancel` during a write, or unplugging the board during one,
  gives the recovery message. A new install brings the board back.

Per board, where it differs:

- [ ] `nmtv` (ESP32, 4 MB): the backup is 4 MB, taken before the first flash as
  [hardware/nmtv.md](docs/hardware/nmtv.md) says.
- [ ] `nerdstick` (ESP32-S3, 16 MB): the backup is 16 MB, taken before the first
  flash as [hardware/nerdstick.md](docs/hardware/nerdstick.md) says.
- [ ] `sticks3` and `stopwatch` (ESP32-S3): the lock check, which reads the
  chip's fuses, passes on a board that is not locked.
- [ ] `cyd`, `cyd2usb`, `cydusbc` and `jc2432w328` (ESP32): the same check, on an
  ESP32, passes on a board that is not locked.
- [ ] `x4`: not offered by the app or by `dhub firmware boards`.

Command line:

- [ ] On the installed `.deb`, `dhub setup` links `~/.local/bin/dhub` and writes
  the Claude Code skill. `dhub setup --remove` takes out only those two.
- [ ] An agent that reads `dhub guide` asks for the board and a clear go-ahead,
  keeps the backup of a maker's firmware, and does not ask for a WiFi password in chat, on a real board.

## Site

- [ ] Rendered site checked on desktop and phone widths with a real packaged
  release, in light and dark mode.
- [ ] Release workflow run on a real tag: assets attached, Pages deployed.

## Known limitations

- Pin assignments for the boards come from standard layouts or research and
  have not all been checked against hardware. The CYD, StopWatch and X4 values
  come from research and are likewise unchecked.
- Release and CI builds have no OTA; OTA exists only for development builds.
- No OTA rollback.
- No battery-life measurement exists.

## Follow-ups

- Repository: `packages/core/tsconfig.json` adds the DOM library and Node types,
  but `packages/core/src` uses neither. Tighten it so the boundary is enforced.
- Repository: `packages/simulator/src/presets.ts` copies panel geometry from
  `firmware/boards/boards.yaml` by hand. Generate it, or keep a test that compares them.
- Interactive SDL sim window (needs `libsdl2-dev`); see
  [docs/hardware/simulation.md](docs/hardware/simulation.md).
- Wokwi whole-firmware simulation (needs an account; deferred).
- Bump to M5GFX and M5Unified 0.3.x for the StopWatch's newer touch chip; build
  every env, as it changes rotation on every board.
- Drive the CYD's extra LED channels (needs a board-table key).
- Larger type on dense round panels such as the 466x466 StopWatch.
- X4 units with a UC8179 controller.
- The 3248S035 and ESP32-S3 CYD variants.
