# Display Hub

Display Hub is a desktop studio for information displays: clock, date, weather,
news, text and images. You build widgets and playlists on your computer, and
the app draws every picture and sends it to ESP32 displays on your network.
The displays are dumb terminals. They show pixels and report button presses,
so one app works with many panel shapes and no firmware change is needed for
a new widget.

The studio runs as an Electron app in `apps/desktop`. A Capacitor shell in
`apps/mobile` runs the same studio on Android with sample data. Firmware for
the displays is in `firmware/`. The protocol between them is in
[docs/protocol.md](docs/protocol.md).

## Quick start without hardware

Virtual displays from `packages/simulator` speak the real protocol, so you can
try the whole flow on your computer. You need Node 22.12 or later.

```sh
pnpm install            # once; the root package.json pins pnpm
pnpm sim                # terminal 1: four virtual displays
pnpm dev                # terminal 2: the Display Hub window
```

In the window, open **Add Device**, press **Pair** next to a simulated display
and type the six-digit code that `pnpm sim` printed (it also shows on the demo
page at `http://127.0.0.1:7790/`). Then make a widget in **Widgets**, add it to a
page in **Playlists**, and choose that playlist under **Showing** on the
display's card in **Devices**. A display can also show one widget by itself.

[docs/getting-started.md](docs/getting-started.md) covers the options, including
`pnpm sim --code 123456` for a fixed code.

## Quick start with a board

The firmware is PlatformIO and Arduino. Build and upload from `firmware/`:

```sh
cd firmware
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt       # PlatformIO and PyYAML
.venv/bin/pio run -e sticks3                    # pick an env from the table below
.venv/bin/pio device list                       # identify the board first
.venv/bin/pio run -e sticks3 -t upload          # close any serial monitor first
```

On Windows use `.venv\Scripts\pip` and `.venv\Scripts\pio`.

Then, with the board on USB, open **Add Device**, then **Set up a new board over
USB**.
The app can install Display Hub firmware on the board and put it on your WiFi
network in the same step. Choose the network on the install form. It saves a
backup of the board first, unless you untick it. The firmware it installs is
the packaged copy, so package it first. See
[docs/flashing-and-ota.md](docs/flashing-and-ota.md#from-the-app-or-dhub).

For WiFi alone, the app sends the name and password over Improv Serial. Either
way, the display then appears on the **Add Device** page. Press **Pair**.

The firmware has a hub client (`firmware/lib/hub`). It is enabled by `hub.enabled`
in `firmware/config.yaml` and only builds on boards with WiFi and a display.
Its host tests cover the protocol, pairing and sessions, and one NerdMiner Stick
has been paired and used with the app.
[docs/getting-started.md](docs/getting-started.md) has the steps.

## Command line

`dhub` runs Display Hub from a terminal, for scripts and AI agents. It is off
until you turn it on in **Settings**, and you can limit it to read only. It is
for Linux. See [docs/cli.md](docs/cli.md), and
[docs/cli-runbooks.md](docs/cli-runbooks.md) for step-by-step jobs.

## Supported displays

These are the firmware envs and what has been seen on real hardware. The
checks are in [TODO.md](TODO.md). The hub client has been used on one
board so far, the NerdMiner Stick.

| Env | Board | Panel | Seen on hardware |
|---|---|---|---|
| `sticks3` | M5Stack Stick-S3 | 240x135 colour, battery | Compiles. One USB boot seen with the earlier template firmware. Display and everything else pending. |
| `stopwatch` | M5Stack StopWatch | 466x466 round | Compiles only. |
| `cyd` | CYD ESP32-2432S028R | 320x240 touch | Compiles only. |
| `cyd2usb` | CYD 2-USB | 320x240 touch | Compiles only. |
| `cydusbc` | CYD USB-C | 320x240 touch | Compiles only. |
| `jc2432w328` | Guition JC2432W328 | 320x240 touch | Compiles only. |
| `nmtv` | NMTech NM-TV-154 | 240x240 colour, touch pad | Set up with `dhub`, paired and playing from the app. Screen and touch also seen with the desk clock build. Read the backup steps before flashing: the web installer erases the stock firmware. |
| `nerdstick` | NerdMiner Stick | 320x170 colour, 2 buttons | Set up, paired and playing from the app: first tests look and work well. Screen, buttons and WiFi also seen with earlier firmware. Read its page before flashing. |
| `x4` | XTEINK X4 | 800x480 e-ink | Build only. Not in the web installer. Never flash with `pio run -e x4 -t upload`. |

The `nmtv-clock` and `nerdstick-clock` envs build the desk clock example in
`firmware/examples/desk-clock`. That example is not part of the hub.

Board details, pins and memory notes are in [docs/boards.md](docs/boards.md).
Per-board hardware notes are in [docs/hardware/](docs/hardware/).

## Repository map

```
apps/desktop/        Electron app: engine host, sockets, mDNS, fetching, files, tray (electron/); UI (renderer/); dhub (cli/)
apps/mobile/         Capacitor shell around the studio for Android; sample data only
packages/core/       models (zod), protocol, frames, data sources, playlist engine; no DOM, no Electron
packages/studio/     React studio and the canvas renderer (src/render); the only code that draws what a display shows
packages/simulator/  virtual displays that speak the protocol, and the demo page
firmware/            ESP32 firmware: boards, lib/ modules, src/, test/, scripts/, sim/, examples/
web/                 Astro site that installs firmware with ESP Web Tools and shows 3D device previews
docs/                protocol, getting started, boards, hardware notes, testing, configuration
.github/             CI and release workflows, shared setup action
```

Design notes: [docs/superpowers/specs/2026-12-23-display-hub-design.md](docs/superpowers/specs/2026-12-23-display-hub-design.md)
and [docs/superpowers/specs/2026-12-23-desktop-cli-design.md](docs/superpowers/specs/2026-12-23-desktop-cli-design.md).

## Checks

From the repository root:

| Task | Command |
|---|---|
| Install | `pnpm install --frozen-lockfile` |
| Type check every package | `pnpm typecheck` |
| Unit tests, all packages | `pnpm test` |
| Build the desktop app | `pnpm build` |
| All three in order | `pnpm check` |
| Desktop end-to-end tests (Playwright) | `pnpm test:e2e` |
| Desktop unit tests, including `dhub` | `pnpm --filter @display-hub/desktop test` |
| Linux `.deb` package (package the firmware first) | `pnpm --filter @display-hub/desktop dist` |
| Firmware host checks | `bash firmware/scripts/check.sh` (build the envs first) |
| Firmware envs | `python3 firmware/scripts/list_envs.py` |
| Site | `cd web && npm ci && npm run check && npm test && npm run build` |

The Android shell builds with `pnpm --filter @display-hub/mobile apk`. It needs
Java 21 and the Android SDK (see [apps/mobile/README.md](apps/mobile/README.md)).

CI runs the firmware env builds and host checks, the site, and the root Node
checks (`node` job).

## Limits

- **No encryption on the network.** The link between app and display is plain
  WebSocket on the LAN. That includes the token, sent once when pairing. Use it
  on a network you trust. The display refuses upgrades that carry an `Origin`
  header, so a web page cannot reach it.
- **One app at a time.** A display accepts one authenticated app. The newest
  one wins and the older link is closed.
- **No cloud, accounts or telemetry.** Library is a JSON file on your computer.
  Weather and place search use Open-Meteo, and news uses RSS feeds. Tokens are
  kept apart from the library, and the OS encrypts them when it can.
- **Android is a preview.** The mobile app shows sample data and does not
  control displays yet.
- **The X4 is build-only.** CI builds it. It has not been seen running.
- **One real display so far.** The hub client has had initial testing on a NerdMiner Stick. Every other board is pending.
- **Not in the MVP:** free-form layouts, sleeping battery displays, and firmware
  that draws widgets itself.

## Docs

| Guide | Contents |
|---|---|
| [Getting started](docs/getting-started.md) | Simulator, the app, and a first board build |
| [Protocol](docs/protocol.md) | Display protocol v1: discovery, pairing, frames |
| [Boards](docs/boards.md) | Board table, build facts, adding a board |
| [Configuration](docs/configuration.md) | Firmware `config.yaml` and `secrets.yaml` keys |
| [Modules](docs/modules.md) | Firmware modules, gating and boundaries |
| [Command line](docs/cli.md) | `dhub`: turning it on, access, saved networks, security |
| [Command line runbooks](docs/cli-runbooks.md) | Step-by-step jobs and fixes, for people and AI agents |
| [Flashing and OTA](docs/flashing-and-ota.md) | Install from the app or `dhub`, upload, web install, OTA, recovery |
| [Testing](docs/testing.md) | Host tests, simulator screenshots, CI |
| [Hardware notes](docs/hardware/) | Per-board research, the simulator and 3D models |
| [TODO](TODO.md) | Physical checks still owed, with dated observations |
| [AGENTS.md](AGENTS.md) | Rules for coding agents |

License: [LICENSE](LICENSE) (MIT). Third-party material: [CREDITS.md](CREDITS.md).
