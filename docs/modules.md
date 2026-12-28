# Firmware modules

This is the reference for the firmware modules under `firmware/lib/`. Each
directory is a PlatformIO library with its public headers in
`firmware/lib/<name>/src/`. The headers are the authority for the API. The
`firmware/src/main.cpp` wires the modules together. With `FEATURE_HUB` it runs the
Display Hub app (`firmware/src/HubApp.{h,cpp}`, screens in `firmware/src/HubView.{h,cpp}`).
Without it, it shows the status screen in `firmware/src/StatusView.{h,cpp}`.

For the desktop studio that sends pictures to these displays, see
[README.md](../README.md).

## Feature gating

`firmware/config.yaml` drives five feature flags. The generator emits them as
compiler defines (0 or 1). See [configuration.md](configuration.md).

| Flag | On when |
|---|---|
| `FEATURE_WIFI` | `wifi.enabled` |
| `FEATURE_OTA` | `ota.enabled`, `wifi.enabled` and `ota_password` in `firmware/secrets.yaml` |
| `FEATURE_DISPLAY` | `display.enabled` and the board has a display |
| `FEATURE_SD` | `sd.enabled` and the board row has an `sd` entry |
| `FEATURE_HUB` | `hub.enabled`, and `wifi.enabled` and a display are also on |

Each optional module wraps its source in `#if FEATURE_<X>`, so a disabled module
compiles to nothing. Code that uses an optional module guards that use the same
way, as `firmware/src/main.cpp` does. The board drivers are chosen by
`BOARD_DRIVER_*`, not by a feature flag.

PlatformIO's dependency finder ignores `#if`. Two settings keep unused libraries
out of a build: `[env] lib_ignore = LovyanGFX` in `firmware/platformio.ini`, and
`unused_libs()` in `firmware/scripts/config/boards.py`. The second keeps
`firmware/lib/storage` out unless `FEATURE_SD` is on, and `firmware/lib/epd` out unless the board
uses the `xteink` driver.

## Always-on modules

| Module | Header | API |
|---|---|---|
| `firmware/lib/core` | `Log.h` | `LOG_E`, `LOG_W`, `LOG_I`, `LOG_D` (printf style, to `Serial`). `LOG_LEVEL` 0 to 4, default 3 |
| `firmware/lib/core` | `Every.h` | `Every(periodMs)`; `due(now)` is true on the first call, then once per period. Wrap-safe, never bursts |
| `firmware/lib/board` | `Board.h` | `board::begin(brightness)`, `update()`, `buttonCount()`, `isPressed(i)`, `batteryPercent()` (-1 if none), `charging()`, `setStatusLed(on)`. `screen()` when `BOARD_HAS_DISPLAY`. `touch()` when `BOARD_HAS_TOUCH`. `touchPadRaw(pad)` and `touchPadBaseline(pad)` when `BOARD_TOUCH_PADS > 0` |
| `firmware/lib/board` | `BootHold.h` | `holdAllButtonsAtBoot(holdMs, progress, onHeld)`. `main.cpp` uses it for the pairing reset at boot (see `lib/hub`) |
| `firmware/lib/input` | `Gesture.h` | `Gesture(debounceMs, doubleMs, longMs)`; `update(raw, now)` returns `GestureEvent::NONE`, `SINGLE`, `DOUBLE` or `HOLD`; `setAssigned(double, hold)`, `reset(raw, now)`, `cancel()`, `pressed()`, `holdFired()` |
| `firmware/lib/input` | `TouchPad.h` | `TouchPad`; `calibrate(raw)` over a few idle reads, `update(raw)` returns pressed, `pressed()`, `baseline()`, `lastRaw()` |
| `firmware/lib/input` | `TouchZones.h` | `touchZone(x, width, zones)`: strip index 0 to zones-1, or -1 |
| `firmware/lib/input` | `AdcLadder.h` | `adc::decodeLadder(raw, upper, n)`: button index for a resistor-ladder reading, or `adc::kNoButton` |
| `firmware/lib/store` | `Settings.h` | `Settings(ns)`; `getU8(key, def)`; `putU8(key, value)` skips the write when the value is unchanged; `getString(key, out, cap)` and `putString(key, value)`. Values are never logged, because some are secrets |
| `firmware/lib/improv` | `Improv.h` | Improv Serial codec: `ImprovParser::feed`, `improvFrame`, `improvRpcResult`, `improvWifiSettings`. No Arduino dependency |
| `firmware/lib/handover` | `WifiHandover.h` | `handover::parse(data, len, ssid, pass)`: reads the WiFi network the desktop app writes with the firmware. No Arduino dependency |

Notes:

- `firmware/lib/board` has three driver files. The board row's `driver` field picks one:
  `BoardM5.cpp` (M5Unified boards, `driver: m5`), `BoardLgfx.cpp` (SPI or 8-bit
  parallel panels and touch set from the board row, `driver: lgfx`) and
  `BoardXteink.cpp` (the X4's SSD1677 e-paper, two ADC button ladders, a power
  button and a battery divider, `driver: xteink`). `Panel_ILI9341.h` and
  `Touch_XPT2046.h` are panel and touch helpers used by the LGFX driver.
- No driver waits for USB serial. The driver owns the panel. `board::screen()`
  returns the `display::Screen` that `Display::begin` draws to.
- Touch zones: `touch_zones: N` in a board row splits the screen width into N
  equal strips. They count as buttons after the physical ones, so the gesture
  code treats them like any other button. Touch pads (`touch_pads`) work the
  same way, read through `TouchPad`. `board::touch()` returns the raw point in
  screen coordinates after rotation and calibration.
- `setStatusLed` drives the LED on an LGFX board whose row has one. It does
  nothing on the other drivers.
- `Gesture` has no Arduino includes. It classifies every press. What a press
  does is the caller's decision. `main.cpp` assigns both double and hold,
  so a single press waits for the double-click window, and logs each event.
  After changing assignments, or when the input must be discarded, call
  `reset()` or `cancel()`.
- `Settings` opens and closes the NVS namespace on each call. The hub keeps its
  pairing in the `hub` namespace, and the desk clock example uses it too.
- `ImprovParser` ignores non-Improv bytes, resyncs after a bad checksum or a
  truncated frame, and keeps working when frames arrive in pieces.
- `BootHold.h` is used by `main.cpp` for the pairing reset at boot (see
  `lib/hub`). `Display::holdProgress()` draws that prompt. The host tests cover
  `BootHold`.

## Optional modules

### `firmware/lib/hub`: Display Hub protocol and server (`FEATURE_HUB`, in progress)

Files: `HubServer.{h,cpp}`, `Session.{h,cpp}`, `Protocol.{h,cpp}`, `Pairing.h`,
`HeaderScan.h` and `Sha256.{h,cpp}`. `firmware/src/HubApp.{h,cpp}` joins the
protocol session to the board: sockets, NVS, the panel and the screens. The wire
protocol is in [protocol.md](protocol.md). The API is not listed here while the
protocol is still changing.

Pairing reset: with `FEATURE_HUB` and a paired display, holding the buttons at
boot forgets the pairing. On a two-button board, hold both buttons for 3 s. Where
the board has touch zones, touch pads, one button or more than two buttons, hold
button 0 alone for 5 s. The hold must start within about 1 s of reset, which is
`kBootHoldGraceMs`. An unpaired display boots without this wait.

### `firmware/lib/net`: WiFi, Improv and OTA

Declared in `firmware/lib/net/src/Net.h`, namespace `net`. Compiled with
`FEATURE_WIFI`. The OTA functions also need `FEATURE_OTA`.

| Call | Behavior |
|---|---|
| `beginWifi(hostname, devSsid, devPass)` | Station mode. First saves a network handed over with the firmware (first sector of the `spiffs` partition) and wipes it. Stored credentials win. Dev credentials from `firmware/secrets.yaml` are used only when nothing is stored, and then stay in RAM, not flash. With neither, no connection is attempted |
| `updateWifi(now)` | Non-blocking. While credentials are set and the stack is not mid-attempt, it reconnects every 10 s |
| `wifiState()`, `ipAddress()` | `WifiState::NoCredentials`, `Connecting` or `Connected`. The IP is `""` when not connected |
| `beginImprov(firmware, version, chip, deviceName)` | Sets the information the Improv client reads back |
| `updateImprov()` | Drains `Serial`, answers Improv requests and runs provisioning. Call from `loop()` |
| `beginOta(hostname, password, onStart)`, `updateOta()` | ArduinoOTA. `updateOta()` runs a whole transfer inline. `onStart()` runs once as the transfer begins. Success restarts the device. On failure, `updateOta()` returns |

Improv shares the log port. Non-Improv bytes are ignored, so log text can sit
next to frames. Provisioning does not block. It is advanced only by
`updateImprov()`. An attempt has a 15 s connection timeout. New credentials
are saved only after the connection succeeds. On failure the previous
credentials are restored. A successful provision answers with an empty result
and no redirect URL, because the device serves no web page.

The loop does not run during an OTA transfer. The `onStart` hook pauses the hub
app and shows the updating screen. With the hub off, it draws the status screen
with `OTA UPDATING` and pushes it at once. Presses
during the transfer are not read. After a failed transfer, the app resets its
gesture state and continues. OTA has no rollback.

### `firmware/lib/display`: `Display`

Built on M5GFX. It draws at any panel size. It does not decide what to show.
The board driver supplies a `display::Screen` (`Screen.h`: `width`, `height`,
`round`, `mono`, `show(canvas)`, `setBrightness`, and optionally `writeRows`).
The display code never touches the panel directly. A driver without `writeRows`
returns false from it, and mono panels always use the canvas.

| Call | Behavior |
|---|---|
| `begin(screen, brightness)` | Allocates the canvas. Call after `board::begin` |
| `canvas()`, `push()`, `layout()`, `mono()` | Draw on the canvas, then copy it to the panel |
| `tick(now)` | Call from `loop()`. Sends a pending frame on a mono screen. No-op on colour |
| `writeRows(y, rows, pixels)`, `pending()` | Writes full-width rows of big-endian RGB565 straight to a colour panel, or into the 1-bit canvas of a mono screen (then `push()` shows it). Returns false if nothing could be written. `pending()` is true while a mono frame waits for its refresh |
| `pushNow()` | Sends a pending mono frame now, ignoring the rate limit |
| `header(title, status, battery, charging)` | Title bar. A battery of -1 shows `--`. Draws only; does not clear or push |
| `splash(name, version)` | About 700 ms and blocking on colour. One frame on mono |
| `holdProgress(action, remainingMs, done)` | Boot prompt for the pairing reset. `action` is cut to 11 characters |
| `fatal(msg)` | Red halt screen, black on mono. Pushes at once |
| `suspend()`, `resume()`, `suspended()` | Frees the canvas for a large one-off allocation. Nothing may draw until `resume()` returns true |

Canvas depth: 1 bit on mono screens. 16 bit with PSRAM. Without PSRAM, 16 bit
up to `kMaxInternal16Bytes` (72 KB), otherwise 8 bit RGB332. Mono screens send
at most one frame per `kMonoPushMs` (2 s), keep the newest, and send it later
through `tick()`.

Shared helpers:

- `Layout.h` (pure, host-tested): `makeLayout(width, height, round)` gives the
  drawing rectangle and a scale. The scale is 1 below 480 px wide, 2 for
  480 to 799 and 3 from 800. A round panel uses the square inscribed in the
  circle.
- `Draw.{h,cpp}` (namespace `draw`): clear, fill, lines, frames, circles, text
  (`label`, `labelRight`, `labelCenter`, `fitSize`) and `upper`. Coordinates are
  logical units, one unit is `scale` pixels. On a mono screen, apps must draw
  through `draw::` so colours map to black and white.
- `Theme.h`: RGB565 palette (`BG`, `PANEL`, `INK`, `DIM`, `LINE`, `ACCENT`,
  `BLUE`, `ALERT`), converted from 8-bit RGB at compile time.

`firmware/src/StatusView.{h,cpp}` is the status screen used when `FEATURE_HUB` is off. It holds a plain
`StatusModel` (WiFi state, IP, battery, charging, OTA state and last action) and
`drawStatus(display, model)`. The title bar shows the project name. The rows
show WiFi, IP, and either `OTA UPDATING` or the last action. To add a screen,
write a model and a draw function. Keep input logic out of them.

### `firmware/lib/epd`: `Ssd1677` (XTEINK X4 only)

A small SSD1677 e-paper driver, used only by `BoardXteink.cpp`. It keeps no
framebuffer: the board driver streams rows from the canvas. `begin(spi, pins)`
returns false when BUSY never clears. `writeRows`, `refresh(fast)` and `sleep()`
do the rest. Each SPI transfer is its own transaction with CS released, so an SD
card can share the bus. The header marks it as unverified on hardware.

### `firmware/lib/storage`: microSD (`FEATURE_SD`)

microSD over Arduino-ESP32's SD library, on boards whose row has an `sd` entry.
Call `storage::begin()` after `board::begin()`, because a card on the display's
SPI bus needs the board driver to set the bus up first. Every call is safe with
no card. Paths start with `/`.

```cpp
if (storage::begin()) {  // after board::begin()
  storage::appendText("/log.txt", "boot\n");
  char buf[64];
  if (storage::readText("/log.txt", buf, sizeof buf) >= 0) LOG_I("%s", buf);
}
```

Also `mounted()`, `totalBytes()`, `usedBytes()`, `exists`, `remove`, `writeText`,
`list` and `end()`. `readText` always NUL-terminates. If the card is pulled, the
next failing call logs once and `mounted()` becomes false. Call `begin()` again
to remount.

## Desk clock example

`firmware/examples/desk-clock/` is an example app, not a `firmware/lib/` module. Its
`include/` headers are pure and host-tested. Its own README describes its
faces, config and envs: [firmware/examples/desk-clock/README.md](../firmware/examples/desk-clock/README.md).

## Host simulator

`firmware/sim/` compiles the real `firmware/lib/display` and `firmware/src/HubView.cpp` code against
M5GFX's software renderer, for PNG screenshots. It is not a firmware module.
See [firmware/sim/README.md](../firmware/sim/README.md).

## Dependency direction

`main.cpp` uses every module. `StatusView` uses `Display`, and uses `net` only
for the WiFi state mapping. `board`, `input`, `store`, `core` and `improv` do
not depend on the optional modules. Keep it that way. Pure logic must not
include Arduino or hardware headers, so `pio test -e native` can build it.

## Adding a module

1. Create `firmware/lib/<name>/src/<Name>.h`, and a `.cpp` if it needs one.
2. If it is optional, add or extend a section in
   `firmware/scripts/config/sections/` whose `features()` returns a
   `FEATURE_<X>` flag. Wrap the `.cpp` in `#if FEATURE_<X>`.
3. If it is pure logic, add `firmware/test/test_<name>/test_main.cpp`. If it
   touches hardware, add it to `lib_ignore` of `[env:native]` in
   `firmware/platformio.ini`, and to `unused_libs()` in
   `firmware/scripts/config/boards.py` when some builds must not link it.
4. Keep every source file at or under 300 lines.
