# Modules

Each directory under `lib/` is a PlatformIO library with its public headers in
`lib/<name>/src/`. `src/main.cpp` wires them together; the headers below are
the authoritative API.

## Feature gating

`config.yaml` drives five flags, emitted as compiler defines (0 or 1) by
`scripts/platformio_config.py`:

| Flag | On when |
|---|---|
| `FEATURE_BLE_HID` | `ble.enabled` |
| `FEATURE_WIFI` | `wifi.enabled` |
| `FEATURE_OTA` | `ota.enabled`, `wifi.enabled` and a password; see [flashing-and-ota.md](flashing-and-ota.md#ota-development-only) |
| `FEATURE_DISPLAY` | `display.enabled` and the board has a display |
| `FEATURE_SD` | `sd.enabled` and the board has an `sd` entry |

Every optional module wraps its whole source in `#if FEATURE_<X>`, so a disabled
module compiles to nothing regardless of PlatformIO's library finder mode. App
code guards each use the same way, as `src/main.cpp` does. Do not call an
optional module from always-on code without a guard.

## Always-on modules

| Module | Header | API |
|---|---|---|
| `lib/core` | `Log.h` | `LOG_E/W/I/D(fmt, ...)` print `[E]`..`[D]` lines to `Serial`; `LOG_LEVEL` 0-4, default 3 |
| `lib/core` | `Every.h` | `Every(periodMs)`; `due(now)` is true on the first call, then once per period; wrap-safe, never bursts |
| `lib/board` | `Board.h` | `board::begin(brightness)`, `update()`, `buttonCount()` (physical buttons plus touch zones), `isPressed(i)`, `batteryPercent()` (-1 if none), `charging()`, `setStatusLed(on)`, `screen()` when `BOARD_HAS_DISPLAY`, `touch()` when `BOARD_HAS_TOUCH` |
| `lib/board` | `BootHold.h` | `holdAllButtonsAtBoot(holdMs, progress, onHeld)`: true if the hold buttons (the first `BOARD_HOLD_BUTTONS`: both on a 2-button board, else button 0) are held for `holdMs`, with the hold starting within `kBootHoldGraceMs` (1000 ms) of the call |
| `lib/input` | `TouchZones.h` | `touchZone(x, width, zones)`: the strip index (0..zones-1) for an x coordinate, or -1; pure, header-only |
| `lib/input` | `AdcLadder.h` | `adc::decodeLadder(raw, upper, n)`: the button index for a resistor-ladder ADC reading, or `adc::kNoButton`; pure, header-only |
| `lib/input` | `Gesture.h` | `Gesture(debounce, doubleMs, longMs)`; `update(raw, now)` returns `NONE`, `SINGLE`, `DOUBLE` or `HOLD`; `setAssigned`, `reset`, `cancel`, `pressed`, `holdFired` |
| `lib/store` | `Settings.h` | `Settings(ns)`; `getU8(key, def)`; `putU8(key, v)` skips the write when unchanged |
| `lib/improv` | `Improv.h` | Improv Serial codec: `ImprovParser::feed`, `improvFrame`, `improvRpcResult`, `improvWifiSettings` |

Notes:

- `board` compiles one driver, chosen by `BOARD_DRIVER_<X>` from the board
  table: `BoardM5.cpp` (M5Unified; also the StopWatch), `BoardGpio.cpp` (plain
  active-low pins in `BOARD_BUTTON_PINS`), `BoardLgfx.cpp` (SPI or 8-bit parallel panel and touch
  configured from the table through M5GFX's LovyanGFX) and
  `BoardXteink.cpp` (SSD1677 e-paper, two ADC button ladders, a power button,
  battery divider). None waits for USB serial. The driver owns the panel:
  `board::screen()` returns the `display::Screen` that `Display::begin` draws to.
- Touch zones: `touch_zones: N` in the board row splits the screen width into N
  equal vertical strips. They count as buttons after the physical ones (index
  `BOARD_PHYSICAL_BUTTONS` onward), so the gesture code treats them like any
  button. `board::touch()` returns the raw point (`down, x, y`) in screen
  coordinates after rotation and calibration, for apps that want coordinates.
  The CYD calibration values are unverified.
- `holdAllButtonsAtBoot` waits up to `kBootHoldGraceMs` (1000 ms) for the hold
  buttons to be pressed, so a boot without a hold continues about 1 s later; a
  board with no buttons returns at once. The grace window exists because the
  GPIO boards' only button is a strapping pin (GPIO 0, or GPIO 9 on the C3):
  held during reset it enters ROM download mode, so it is pressed right after
  reset instead. While held it calls `progress(remainingMs)`. When the hold
  completes, `onHeld()` runs first (the maintenance action), then `progress(0)`
  draws the done screen, then it waits for release for at most 5000 ms before
  continuing. The default app's hold times are in
  [getting-started.md](getting-started.md#4-use-the-default-app).
- `Gesture` is header-only with no Arduino includes. A press is always
  classified; whether it maps to an action is the caller's decision. After
  changing assignments or the link state, call `reset()` or `cancel()`.
- `Settings` opens and closes the NVS namespace on every call: read-only for
  `getU8` (a missing namespace returns `def` and is not created), read-write for
  `putU8`. The default app does not use it; the macro example persists the
  active profile with it.
- `ImprovParser` ignores non-Improv bytes, resyncs after a bad checksum or a
  truncated frame, and has no Arduino dependency.

## Optional modules

### `lib/ble_hid`: `BleKeyboard` (`FEATURE_BLE_HID`)

| Call | Behavior |
|---|---|
| `begin(name, keystrokeMs)` | Starts NimBLE and advertising as `name` |
| `update(now)` | Call every loop; advances the press, hold, release, gap phases |
| `send(mods, usage)` | Accepts one stroke when `ready()` and `idle()`; otherwise returns false. Modifier-only chords use `usage 0` |
| `releaseAll()` | Drops an unsent stroke and releases a held key |
| `connected()`, `ready()` | Link up; link up, encrypted and subscribed |
| `linkGeneration()` | Changes on connect, disconnect, resubscribe, bond clear or failed encryption; abort work when it changes |
| `setBatteryLevel(pct)`, `clearBonds()` | Battery service value; remove all bonds |

There is no queue: a stroke accepted before a reconnect is never sent after it.
Release is an explicit all-zero report. The HID report descriptor is fixed;
changing it requires telling users to forget the device and re-pair.

### `lib/net`: WiFi, Improv, OTA (`FEATURE_WIFI`, `FEATURE_OTA`)

Declared in `Net.h`, namespace `net`:

| Call | Behavior |
|---|---|
| `beginWifi(hostname, devSsid, devPass)` | Station mode; stored credentials win, dev credentials are used only when none are stored and are kept in RAM (never written to flash); with neither, no connection is attempted |
| `updateWifi(now)` | Non-blocking; while not connected and credentials are configured, retries every 10 s (the framework also auto-reconnects) |
| `wifiState()`, `ipAddress()` | `NoCredentials` (no SSID in the STA config), `Connecting` or `Connected`; `""` when not connected |
| `beginImprov(firmware, version, chip, deviceName)` | Registers the info reported over Improv and announces state |
| `updateImprov()` | Drains `Serial`, answers Improv RPCs and provisions WiFi; call from `loop()` |
| `beginOta(hostname, password, onStart = nullptr)`, `updateOta()` | ArduinoOTA. `updateOta()` runs a whole transfer inline; `onStart()` runs once as it begins. Success restarts the device; on failure `updateOta()` returns |

Improv shares the log port, so log text and frames can interleave and
non-Improv bytes are ignored. Provisioning is non-blocking: it is advanced only
by `updateImprov()`, allows a connection attempt 15 s, persists the new
credentials only after a successful connection, and restores the previous
credentials on failure. A successful provision answers with an RPC result that
has no redirect URL, because the device serves no web page.

The loop does not run during an OTA transfer. The default app's `onStart` hook
releases any held key and draws the `OTA UPDATING` row once; button presses
during the transfer are never read. If the transfer fails, the app resets its
gesture state and carries on.

### `lib/display`: `Display` (`FEATURE_DISPLAY`)

Built on M5GFX; works for any panel size. It draws; apps decide what to show.
The board driver supplies a `display::Screen` (`Screen.h`: `width`, `height`,
`round`, `mono`, `show(canvas)`, `setBrightness`), and the display code never
sees the panel itself.

| Call | Behavior |
|---|---|
| `begin(screen, brightness)` | Allocates the canvas; call after `board::begin` |
| `canvas()`, `push()`, `layout()`, `mono()` | Compose on the canvas, then copy it to the panel |
| `tick(now)` | Call from `loop()`; sends the pending frame on a mono screen, no-op on colour |
| `header(title, status, battery, charging)` | Shared title bar (battery -1 shows `--`); does not clear or push |
| `splash(name, version)` | About 700 ms and blocking on colour; one frame on mono |
| `holdProgress(action, remainingMs, done)` | Boot maintenance screen, `action` truncated to 11 characters |
| `fatal(msg)` | Red halt screen (black on mono) |

`Layout.h` is pure and host-tested (`test_layout`): `makeLayout(w, h, round)`
gives the drawing rectangle and a scale, 1 below 480 px wide, 2 for 480-799 and
3 from 800. On a round panel the rectangle is the square inscribed in the circle.
Drawing helpers take logical units and multiply by the scale.

Canvas depth: 1-bit on mono screens; 16-bit with PSRAM; without PSRAM 16-bit up
to `kMaxInternal16Bytes` (72 KB), else 8-bit RGB332. Mono screens send at most
one frame per `kMonoPushMs` (2 s), keeping the newest, and show a static hold
prompt. Apps that draw on a mono canvas must use the `draw::` helpers, which map
Theme colours to black and white; raw colours do not.

`Theme.h` holds the RGB565 palette. `Draw.{h,cpp}` are shared text and shape
helpers (namespace `draw`) used by `Display`, `StatusView` and the macro
example's screens. `src/StatusView.{h,cpp}` is the default app's screen: a
plain `StatusModel` (Bluetooth, WiFi and IP, battery, last action) and
`drawStatus()`. The Display object in `main.cpp` is named `disp`. Add screens
by writing a model and a draw function; keep input logic out of them.

### `lib/epd`: `Ssd1677` (XTEINK X4 only)

A small SSD1677 e-paper driver, included only by `BoardXteink.cpp`. It keeps no
framebuffer: the board driver streams rows from the canvas. `begin(spi, pins)`
returns false when BUSY never clears (nothing answering, or a different
controller); `writeRows`, `refresh(fast)` and `sleep()` do the rest. Each SPI
transfer is its own transaction with CS released, so an SD card can share the
bus. Unverified on hardware. `scripts/config/boards.py` keeps the library out
of every other build.

### `lib/storage`: SD card (`FEATURE_SD`)

microSD over Arduino-ESP32's SD library, for boards with an `sd` entry in the
board table; enable with `sd: {enabled: true}`. Call `storage::begin()` after
`board::begin()`, because a card that shares the display's SPI bus needs the
board driver to set the bus up first. Every call is safe with no card. Paths
start with `/`.

```cpp
if (storage::begin()) {                      // after board::begin()
  storage::appendText("/log.txt", "boot\n");
  char buf[64];
  if (storage::readText("/log.txt", buf, sizeof buf) >= 0) LOG_I("%s", buf);
  storage::list("/", [](const char* n, size_t sz, bool dir) { LOG_I("%s %u%s", n, (unsigned)sz, dir ? "/" : ""); });
}
```

Also `mounted()`, `totalBytes()`, `usedBytes()`, `exists`, `remove`,
`writeText` and `end()`. `readText` always NUL-terminates. If the card is
pulled, the next failing call logs once and `mounted()` turns false; call
`begin()` again to remount. Compiled in only with `FEATURE_SD`.

## Dependency direction

`main.cpp` depends on every module. `Display`, `StatusView`, `BleKeyboard`
and `net` do not depend on each other except `StatusView -> Display` and
`StatusView -> Net` (for the `WifiState` mapping). `board`, `input`, `store`,
`core` and `improv` know nothing about the optional modules. `lib/storage` and `lib/epd` are
linked only where used (see `unused_libs()` in
[boards.md](boards.md#build-facts-platformioini)). Keep it that way:
pure logic stays free of Arduino headers so it runs under `pio test -e native`.

## Adding a module

1. Create `lib/<name>/src/<Name>.h` (and `.cpp`).
2. If it is optional, add a section module under `scripts/config/sections/` that
   returns a `FEATURE_<X>` flag from `features()`, and wrap the `.cpp` in
   `#if FEATURE_<X>`.
3. If it is pure logic, add `test/test_<name>/test_main.cpp`; if it touches the
   hardware, add it to `lib_ignore` of `[env:native]` in `platformio.ini` (and, if it
   must stay out of some builds, to `unused_libs()`).
4. Keep every file at or under 300 lines.
