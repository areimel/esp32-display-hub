# Desk clock on the NerdMiner Stick

## Context

The stick runs the template's default macro-keyboard app. You want the clock and weather demo from the NM-TV-154 on it,
reworked for a 320x170 screen and two buttons. The example (`examples/desk-clock`) was written to be board-agnostic, and
the stick already has what it needs: WiFi, a display driver, and `Display::suspend()` for boards without PSRAM.
The gaps are in layout and controls:

| Now, at 320x170 | Cause |
|---|---|
| Weather readings in the smallest text | sizes step up only when height is 200 or more |
| Word clock fills about half the width | square letter pitch |
| Analog has no date and empty sides | date needs height 200 or more |
| About cuts off its last rows (brightness, uptime, reset) | one column of about 17 rows |
| Upper button does nothing | `main.cpp` reads only button 0 |
| About says "CLASSIC+BLE" | hardcoded; the S3 has BLE only |

## Decisions

**Yours:** same seven screens with wide layouts; upper = previous, lower = next, hold either = the screen's action;
current weather only.

**My calls, correct any of them:**
- New env `nerdstick-clock`. Same `config.yaml`, so units, timezone and refresh stay as on the NM-TV.
- The square layouts and the one-button controls do not change.
- Build-from-source only, not in the web installer, like `nmtv-clock`.
- The clock stays on the stick when we finish. `pio run -e nerdstick -t upload` puts the macro app back.
- Add simulator screenshots for the clock faces, so layouts are checked before flashing and the square ones are proven unchanged.

## Approaches

- **A. One shared example, with a wide layout inside each face that needs it (chosen).** Logic, weather, time and settings
  stay in one place. Cost: some face files hold two layouts.
- **B. A separate stick example.** Free to diverge, but copies the weather, time, paging and settings code.
- **C. A general layout engine.** Too much machinery for two screen shapes.

## Wide layouts

`facekit::wide()` is true when the screen is at least 300 units wide and at least 1.5 times as wide as it is high. That
covers 320x170 and leaves 240x240, 240x135 and 320x240 on the stacked layouts.

```
DIGITAL                              ANALOG
+--------------------------------+   +--------------------------------+
|        10:24                   |   |    .-12-.        10:24         |
|      (nearly full width)       |   |  /   |   \       36 AM         |
|                                |   | 9    o--  3                    |
| 36 AM            WED DEC 23    |   |  \       /     WED DEC 23      |
|       72F PART CLOUDY          |   |    '-6-'       72F CLEAR       |
+--------------------------------+   +--------------------------------+
WORD                                 WEATHER
+--------------------------------+   +--------------------------------+
| I T L I S A S A M P M          |   | WEATHER                        |
| A C Q U A R T E R D C          |   |   \ | /      72F               |
| T W E N T Y F I V E X          |   |  -- O --     PART CLOUDY       |
|  (letters spread to the full   |   |   / | \      H75  L61          |
|   width, same grid)            |   |              HUM 40%  WIND 5   |
+--------------------------------+   | UPDATED 3 MIN AGO              |
BINARY: keeps its layout; tuned      +--------------------------------+
only if the render shows a need.     ABOUT: two columns, shorter labels,
STATUS: unchanged.                   every row visible.
```

Syncing, no WiFi, no location and stale-weather states must also fit each layout.

## Steps

Medium: about 5 commits on a new branch `feat/nerdstick-desk-clock`, tagged with the session slug. No push without a yes.

**1. Design doc.** `docs/superpowers/specs/2026-12-23-nerdstick-desk-clock-design.md`, from this plan.

**2. Clock faces in the simulator.** Nothing in the faces changes yet.
- `[env:sim-clock]` extends `env:sim` with the clock's config, includes and face sources, plus a small
  `sim/clock_main.cpp` with fixed sample data. Move `PngScreen` from `sim/main.cpp` to a shared header.
- `scripts/sim.py --clock [board]` renders each face, including the unsynced and stale states.
- Treat `sim-clock` as host-only in `scripts/list_envs.py` and `scripts/platformio_config.py`, with a test.
- Save the 240x240 renders in the scratchpad as the "before" reference.

**3. Env and buttons.** Tests first.
- `platformio.ini`: `[env:nerdstick-clock]` extends `env:nerdstick`. It must **append** the clock includes to the board's
  USB flags; `nmtv-clock` can simply replace its flags, this one cannot. Add it to `default_envs`.
- New pure `examples/desk-clock/include/Controls.h`: (button, gesture, button count) to next, previous, action or none.
  One button behaves exactly as today. With two, a short press acts on release with no double-press wait.
- `src/main.cpp`: one `Gesture` per button; a hold on one cancels the other, so holding both cannot run the action twice.
- `test/test_clock_controls/`.

**4. Wide faces.** `FaceKit`, `FaceDigital`, `FaceAnalog`, `FaceWord`, `FaceWeather`, `FaceAbout`. Reuse
`draw::fitSize`, `facekit::centerFit`, `facekit::weatherIcon` and `clockmath::*`. The Bluetooth row follows the chip.

**5. Flash and check.** Re-identify the port by MAC, chip and flash size, then upload `nerdstick-clock`. I read the
serial log; you look at the screens and buttons. Fix what you find.

**6. Docs.** Example README (boards, controls, env recipe), `docs/boards.md`, `docs/hardware/nerdstick.md`, `README.md`,
`AGENTS.md`, `TODO.md`, `sim/README.md`. Only what we observed is marked as observed.

## Team

Small: 3 Sonnet subagents. I do the simulator, env, buttons, the other faces, the device and the final checks.

| # | Assignment | Owns |
|---|---|---|
| 1 | Wide weather and About faces, in its own worktree after step 3 | `FaceWeather.cpp`, `FaceAbout.cpp` |
| 2 | Docs, while I do bring-up | the step 6 files |
| 3 | Fresh review of the finished diff | nothing (read-only) |

## Verification

- `pio test -e native`, the Python tests, and `scripts/sim.py --check-baseline`.
- Clock renders: **240x240 must be byte-identical to the "before" set**; I look at every 320x170 render for overlap,
  clipping and wasted space.
- Build every env from `scripts/list_envs.py`, then run the packaging tests.
- In `web/`: `npm run check`, `npm test` and `npm run build`. No web change is planned; this confirms it.
- On the stick, serial: boot, 2 buttons, WiFi, NTP sync, weather HTTP 200, stack and heap headroom, display back after a fetch.
- On the stick, you: seven screens, both buttons, hold actions, and the last screen and 12/24 h choice kept after a restart.
- The NM-TV is not plugged in, so its result after this change is build and render only, and will be recorded that way.

## Risks

- **Brightness steps will look small.** The backlight setting you approved keeps this panel between about 75% and 100%,
  so the About screen's brightness action has little visible effect. I would leave it.
- **Lower button is also BOOT.** Holding it while the stick restarts enters flashing mode. Normal presses are fine.
- **Weather fetches free the screen buffer** because there is no PSRAM, so the clock can pause briefly every 15 minutes.
  I will measure whether the S3 has enough memory to skip that, and only then change it.
- **This build contains your weather location and WiFi credentials** from `secrets.yaml`. It goes only on your stick.
