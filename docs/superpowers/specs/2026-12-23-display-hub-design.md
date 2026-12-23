# Display Hub MVP design

Approved 2026-12-23 (plan reviewed by the owner in session).

**Intent.** One app to build information screens (time, weather, news) and play
them on many cheap ESP32 displays of different shapes. Inspired by TRMNL, but
simpler and not tied to one device.

**Goals.** Desktop studio; displays as dumb terminals; several displays at once,
each with its own playlist; colour and e-ink panels; shared code for a later
Android app; a demo that works without hardware.
**Non-goals for the MVP.** Free-form placement, cloud, accounts, sleeping battery
devices, Android device control, flashing from the app.
**Anti-goals.** New firmware for every new widget; settings on the display.

## Approaches

1. **App renders and connects out to displays (chosen).** No inbound firewall rule,
   instant updates, button events on the same link, works from a phone.
2. Displays poll the app, as TRMNL does. Better for sleeping e-ink; needs a
   reachable server in the app. Can be added later.
3. Displays draw widgets. Every new widget would need new firmware.

## Parts

- `packages/core`: models (zod), protocol, frame encoding, data sources, playlist
  engine. No DOM, no Electron. Platform services come in through `Platform`
  (`ports.ts`); the studio talks to the engine through `HubApi` (`api.ts`).
- `packages/studio`: React studio and the canvas renderer (`src/render`). The same
  renderer draws previews and device frames, so a preview is what the display shows.
- `packages/simulator`: virtual displays speaking the real protocol.
- `apps/desktop`: Electron. Main runs the engine, sockets, mDNS, fetching and files;
  a hidden window renders frames; closing the window leaves it in the tray.
- `apps/mobile`: Capacitor shell around the studio with sample data.
- `firmware/`: hub client on the existing board, WiFi and display libraries.
- Protocol: `docs/protocol.md`.

**Screens.** A layout (full, columns, rows, hero, quarters) filled with widgets
(clock, date, weather, news, text, image). Widgets adapt to their box, so one
screen suits every panel. Round panels draw inside the inscribed square.

**Starter content.** The desk clock's digital, analog, binary, word and weather
faces, ported to the renderer. Second hands and second counters are dropped:
frames change once a minute.

**Calls made by the builder.** JSON file storage; tokens stored apart from the
library, encrypted by the OS when available; Open-Meteo for weather and place
search; RSS for news; no telemetry.
