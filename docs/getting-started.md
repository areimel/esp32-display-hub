# Getting started

Display Hub is a desktop studio for small ESP32 displays. You can
try the whole app without hardware: the simulator runs virtual displays that
speak the same protocol as a real one. The steps for a board follow.

Hardware status is in [../TODO.md](../TODO.md). One NerdMiner Stick has been
paired and used with the app; other boards are pending.

## Without hardware

### 1. Install

From the repository root, with Node 22.12 or later:

```sh
pnpm install
```

The root `package.json` pins pnpm (`packageManager`). Install pnpm through
corepack or any other method that uses that version. The first install also
downloads Electron.

### 2. Start the simulated displays

In one terminal:

```sh
pnpm sim
```

The default displays are `cyd`, `sticks3`, `nmtv` and `x4`. They listen on
ports 7780 upward and advertise over mDNS. The terminal prints each address,
and the demo page at `http://127.0.0.1:7790/` lists them too. Options:

| Option | Effect |
|---|---|
| `pnpm sim nmtv x4` | Only the named presets (`cyd`, `sticks3`, `nmtv`, `nerdstick`, `stopwatch`, `x4`) |
| `--code 123456` | Fixed pairing code instead of a random one (six digits) |
| `--no-mdns` | Do not advertise; add the address by hand in the app |
| `--port <n>`, `--web-port <n>` | First display port (default 7780) and demo page port (default 7790) |

Run `pnpm sim --help` for the full list.

### 3. Start the app

In a second terminal:

```sh
pnpm dev
```

This builds the Electron shell and opens the Display Hub window.

### 4. Pair a simulated display

1. Open **Add Device**. Under **Pair a display on your network** the app lists
   the displays it finds. For a display with mDNS off, open **Don't see it? Add
   it by address** and give `ws://127.0.0.1:7780/ws` (the first simulated
   display).
2. Press **Pair** next to the display. Its six-digit code appears in the
   `pnpm sim` terminal and on the demo page.
3. Type the code into the app, name the display and choose what it shows. The
   display then has a card in **Devices**.

Stop `pnpm sim` with Ctrl+C.

### 5. Make a widget and show it

A **widget** is one saved item: a clock, date, weather, news, text or image with
its options. A **playlist** is a list of pages. Each page has a layout, a time
and one widget per cell. A display shows a playlist or one widget.

1. Open **Widgets** and press **New widget**. Choose clock (with a face, such as
   digital, or a watch with a world map), date, weather, news, text or image,
   set its options and save.
2. To show it by itself, open the widget and press **Show on...**.
3. To show several, open **Playlists** and make a playlist. Add a page, pick its
   layout (full, two columns, two rows, one large and two small, or quarters),
   then fill each cell with a widget and choose dark or light.
4. Press **Show on...**, or choose the playlist under **Showing** on the
   display's card in **Devices**.

The preview shows the same picture the display gets: both use the studio's
renderer. Changing a widget changes it everywhere it is used.

## With a board

Build the firmware with PlatformIO in `firmware/`. Pick an env from
[boards.md](boards.md) or from `python3 firmware/scripts/list_envs.py`.

### 1. Set up the tools

```sh
cd firmware
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt   # PlatformIO and PyYAML
```

On Windows use `.venv\Scripts\pip` and `.venv\Scripts\pio`. The first build
downloads the pinned platform and libraries.

### 2. Build

```sh
.venv/bin/pio run -e sticks3
```

Each build validates `config.yaml` and `secrets.yaml` (if present) first. A bad
value stops the build with `Configuration error:` and the key's path.

### 3. Upload and read the log

Identify the device before you flash it. Port names are examples.

```sh
.venv/bin/pio device list
.venv/bin/pio run -e sticks3 -t upload
.venv/bin/pio device monitor
```

Close the serial monitor before uploading. The firmware never waits for a USB
serial host. Its log prints the project name, version and board at boot.

For the NM-TV-154, the NerdMiner Stick and the XTEINK X4, read the board's
page in [hardware/](hardware/) before the first flash. Those pages describe
backups and recovery. The X4 is build-only: never flash it with
`pio run -e x4 -t upload`.

### 4. Install and set up WiFi from the app

The app can do this step instead of PlatformIO's upload, or after it. Connect
the board by USB. In the app, open **Add Device**, go to **Set up a new board
over USB** and follow its steps:

1. Choose the USB port the board is on. The app lists the serial ports it finds
   and chooses none for you.
2. Choose **Install Display Hub on it**, and name the board. A backup of the
   board is saved first unless you untick it. Erase is off by default. For a
   board that already runs Display Hub, choose **Only set up WiFi** instead.
3. Choose WiFi on the same form: a saved network, a new one, or **Leave WiFi as
   it is**. The network is written with the firmware, so one install leaves the
   board on it.

The app then says whether the board joined. The display then appears in the
list of found displays on the same page, ready to pair. If the install worked but WiFi did not join, the app
offers WiFi again without installing a second time.

The install step needs the packaged firmware. From a checkout, package it first,
after building every env. See
[flashing-and-ota.md](flashing-and-ota.md#package-locally). Without it the app
says it came without firmware, and WiFi setup still works.

`dhub` does the same from a terminal: [cli.md](cli.md#board-setup).

For development you can put `wifi_ssid` and `wifi_password` in
`firmware/secrets.yaml` (copy `secrets.example.yaml`). Those are used only when
the device has no stored credentials, and they are compiled into your local
image, so do not publish that image.

### 5. Pair

Pairing uses the same flow as the simulator (step 4 above). The board's hub
server is on port `hub.port` (7780 by default) and is enabled by `hub.enabled`
in `firmware/config.yaml`. It needs WiFi and a display. Pairing has not been
observed on any board yet (see [../TODO.md](../TODO.md)).

## Next

- Protocol between the app and a display: [protocol.md](protocol.md).
- Firmware configuration: [configuration.md](configuration.md).
- Flashing, recovery and OTA: [flashing-and-ota.md](flashing-and-ota.md).
- Tests and checks: [testing.md](testing.md).
