# Flashing, OTA and releases

Pick how to get firmware onto a board: the app's **Add Device** page or
`dhub firmware` (both install the packaged firmware), USB upload from
PlatformIO, the browser installer built from a release, or OTA for development
builds. `dhub` flashing has been run on one NM-TV-154. The app's **Add Device** page, the
browser installer, OTA and the release workflow have not been run on hardware yet. See [../TODO.md](../TODO.md).

## Before any flash

- Run `firmware/.venv/bin/pio device list` and reidentify the board. Port names
  such as `/dev/ttyACM0` or `COM5` are examples, not stable identifiers.
- Confirm the chip and flash size match the env before writing anything.
- Close every serial monitor before uploading.
- The app and `dhub firmware flash` back up the whole flash by default. Check the
  file's size against the board's flash before you rely on it. A board that
  already runs Display Hub can be installed without a backup.
- Back up the maker's firmware first on these boards, which still run it. Flashing
  removes it.
  - NM-TV-154 (`nmtv`, `nmtv-clock`): take the full 4 MB backup in
    [hardware/nmtv.md](hardware/nmtv.md#4-backup-and-restore-do-this-first).
  - NerdMiner Stick (`nerdstick`, `nerdstick-clock`): take the full 16 MB backup in
    [hardware/nerdstick.md](hardware/nerdstick.md#4-backup-and-restore-do-this-first).
- Flash only the board the owner has named, and only with the owner's
  authorization.

## From the app or dhub

**Set up a new board over USB** on the app's **Add Device** page and
`dhub firmware` share one flasher.
The steps are in [getting-started.md](getting-started.md#4-install-and-set-up-wifi-from-the-app)
and [cli.md](cli.md#board-setup). Both use the firmware packaged for this copy
of the app (see [Package locally](#package-locally)). `dhub firmware boards`
lists what is there.

Before anything is written, the app checks:

- the board on the port is the one listed when you chose it. A different board
  on that port is refused. Boards whose USB chip has no serial number, such as
  many with a CH340, look the same as others of their kind;
- the board has the chip the firmware is built for, and its flash is at least
  the size the firmware needs;
- the board is not locked by secure boot or flash encryption. The app reads the
  chip's fuses as `esptool.py` does. It refuses a chip it cannot check;
- every firmware file matches its size and SHA-256 hash.

A failed check changes nothing on the board.

**Backup.** On by default. The whole flash is read before the first write and
saved to the `backups` folder in the data folder, `~/.config/Display Hub/backups/`
unless `DISPLAY_HUB_DATA_DIR` is set. The backup is compared with the board's own
checksum first; if it does not match, nothing is written. Each file is named
`<port>-<board MAC>-<date>-<time>.bin`, and it is readable and writable by your
user only. It is complete on disk before the first write. A backup is never
overwritten. If it cannot be saved, nothing is written. In the app, untick **Save a backup first**
to skip it. With `dhub`, add `--no-backup`. Use it when the board already runs
Display Hub, or when the person asks.

**Erase.** Off by default. It wipes the whole flash before the write, so saved
WiFi and pairing are lost. In the app, tick **Erase everything first**. With
`dhub`, add `--erase` and `--yes`.

**What is never written.** Without erase, the write covers the bootloader, the
partition table, the boot selection data and the app, in the layout the package
ships. The NVS partition is never written in that case. A firmware whose parts
would reach NVS is refused. The X4 is not offered at all. See the next section.

**WiFi in the same install.** The network you choose is written with the firmware,
so one install leaves the board on that network. In the app, choose the network on
the install form, or **Leave WiFi as it is**. With `dhub firmware flash`, the only
saved network is used by default. `--network <name>` picks another and `--no-network`
skips WiFi.

The network goes to a small data sector outside the settings partition (NVS),
as plain text, until the board's first boot. The firmware moves it into its
settings and then erases that sector. Until that boot, anyone who can read the
board's flash can read the name and password.

If the install worked but WiFi did not join, do not install again. The app shows
the reason and offers WiFi again. With `dhub`, run
`dhub wifi setup --port <port> --network <name>`.
An install without erase does not write the NVS partition, so pairing survives it.
This has been seen with `dhub` on one NM-TV-154. Other boards are pending; see
[../TODO.md](../TODO.md).

## USB upload

```sh
firmware/.venv/bin/pio device list
firmware/.venv/bin/pio run -d firmware -e <env> -t upload
firmware/.venv/bin/pio device monitor
```

- Pin a port locally in `firmware/platformio_override.ini` (gitignored):
  `upload_port = /dev/ttyACM0`.
- If the port does not appear, use a data cable and put the board in download
  mode. The key sequence is board specific and not verified here.
- A normal upload should keep the WiFi credentials, because it does not write the
  NVS partition. This is not observed yet. It is pending a physical check.

### Recovery

```sh
firmware/.venv/bin/pio run -d firmware -e <env> -t erase   # erases the whole flash, including NVS
firmware/.venv/bin/pio run -d firmware -e <env> -t upload
```

After an erase, WiFi must be provisioned again, and the display must be paired with the hub again. Erase only a device the owner
has named.

## Browser installer

The site in `web/` embeds `esp-web-tools` and installs from the packaged
firmware. It needs a browser with Web Serial (Chrome, Edge or Opera on desktop).

What it writes, per board (`<board>/manifest.json`):

| Part | Offset |
|---|---|
| `bootloader.bin` | `0x1000` on ESP32, `0x0` on ESP32-S3 and ESP32-C3 |
| `partitions.bin` | `0x8000` |
| `boot_app0.bin` | the `otadata` partition offset from that board's `partitions.bin` |
| `firmware.bin` | the first `app` partition offset |

No merged image is used, and nothing is written inside the NVS partition. So a
normal install should keep stored WiFi credentials. This is pending a physical
check. The packager checks the layout for each board. It fails if any part
overlaps NVS, or if the app is larger than its partition. The manifest sets
`new_install_prompt_erase: true`, so the installer offers an erase, and the
user chooses. With `wifi.enabled: true`, the manifest sets
`new_install_improv_wait_time: 15`, so the installer offers Improv WiFi setup
after the flash.

### Package locally

Packaging reads existing build outputs, so build first. The packager checks that
each env's `firmware.bin` is newer than its generated configuration, and stops
otherwise. It does not compare a build with the source files. After any firmware
change, rebuild every env before you package. The `.deb` from
`pnpm --filter @display-hub/desktop dist` copies `web/public/firmware` into the app,
so package the firmware before you build the `.deb`. An app without it says it
came without firmware.

The packager refuses an
env whose `firmware/secrets.yaml` sets any value, or that has OTA compiled in, because
`firmware.bin` would hold those values in plaintext. Move `firmware/secrets.yaml` aside
and rebuild before packaging for publication.

```sh
for e in $(python3 firmware/scripts/list_envs.py | python3 -c "import json,sys;print(' '.join(json.load(sys.stdin)))"); do
  firmware/.venv/bin/pio run -d firmware -e "$e"
done
firmware/.venv/bin/python firmware/scripts/package_firmware.py --version vX.Y.Z --output web/public/firmware
cd web && npm ci && npm run build
```

| Option | Meaning |
|---|---|
| `--output DIR` | Required. Packager-owned names are swapped in together. Other files in `DIR` are untouched |
| `--version` | `vX.Y.Z` or `X.Y.Z`, with an optional suffix. Default `git describe --tags --always`, else `0.0.0-dev` |
| `--commit` | Full lowercase SHA. Default `git rev-parse HEAD` |
| `--env ENV` | Package only this env. Repeat for several. Default: every env whose board id equals its env name |
| `--project DIR` | Project root. Default is `firmware/` |
| `--allow-secrets` | Package even though `firmware/secrets.yaml` sets a value or OTA is compiled in. Prints a warning. Local use only; never publish the output |

Aliases such as `nmtv-clock` (a second env on the `nmtv` board) are not packaged
by default. Two envs for one board cannot be packaged in one run. All packaged
boards must share one config file, because `index.json` holds a copy of the
parsed `firmware/config.yaml`, so that file must contain no secrets.

Output: `index.json` (schema version 3), plus one directory per board. Each
directory holds the four `.bin` files and `manifest.json`.

Each board in `index.json` also carries the facts the site shows. They come from
`firmware/boards/boards.yaml`: `buttons` (physical buttons plus touch zones),
`touchZones`, `touch`, `display` (`false` or `{width, height, round, mono}`),
`sd` (the board has a slot, whether or not the build uses it) and `battery`.
The site rejects other schema versions, so package again after updating from
version 2.

If `web/public/firmware/` is absent, `npm run build` still succeeds, and the site
shows a "No release published yet" state. If it is present, the build checks
every part's size and SHA-256, and refuses to build on a mismatch.

### Site environment variables

| Variable | Used for |
|---|---|
| `BASE_PATH` | Astro `base`, for example `/my-repo/` on GitHub Pages. Default `/` |
| `SITE_URL` | Astro `site`. Default `http://localhost:4321` |
| `REPO_URL` | "Source" link on the page. Falls back to `GITHUB_REPOSITORY`, else no link |

Page copy is in `web/src/content/site.ts`. The project name, tagline and
description come from `index.json` when a release is packaged.

The board picker selects nothing until the visitor does, because the installer
checks only the chip family and cannot tell similar boards apart. `site.ts` also
holds the picker's `families`, how to recognise a board (`boardNotes`), what has
been observed on hardware (`observed`, kept in step with
[../TODO.md](../TODO.md)), the hero screens (`lineup`) and boards that are never
packaged (`manualBoards`). A packaged board named in none of these still
appears, under "Other boards" and marked untested.

## XTEINK X4: no web installer

The X4 board row has `installer: false`. CI builds the `x4` env, but
`firmware/scripts/package_firmware.py` skips it, so it never reaches `index.json`
or the web installer. The reasons: the installer writes the bootloader and the
partition table, which is unsafe on a unit with the vendor's layout. Some X4
units are reportedly USB-locked until the vendor firmware is unlocked. Nothing
here has been tried on a device. See
[hardware/xteink-x4.md](hardware/xteink-x4.md#flashing-recovery-and-bricking-risk-read-before-flashing).

If you flash one by hand, do it only on a unit the owner has named:

1. Check the lock status: with a known data cable and the device awake, does a
   serial port appear?
2. Verify the chip and flash identity (`esptool flash_id`) on that port.
3. Take a full 16 MB backup:
   `esptool.py --chip esp32c3 -p <port> -b 921600 read_flash 0x0 0x1000000 x4-stock-backup.bin`.
4. Write the app image only, at `0x10000`. Do **not** use
   `pio run -e x4 -t upload`: it also writes the bootloader and the partition
   table. The app-only command is
   `esptool.py --chip esp32c3 -p <port> -b 921600 write_flash 0x10000 firmware/.pio/build/x4/firmware.bin`.
   It has not been tried here.
5. Never erase flash, never write the bootloader or partition table, and never
   touch NVS (`0x9000`).

The `stopwatch` env has only been compiled. Its board row has no `installer`
key, so `firmware/scripts/package_firmware.py` packages it like any other board.

## OTA (development only)

OTA is compiled in (`FEATURE_OTA`) only when all of these hold. Otherwise the
build prints the warning and continues without OTA. CI and release builds have
no `firmware/secrets.yaml`, so they ship with OTA off. The rules are in
[configuration.md](configuration.md#ota-gating).

| Condition | Warning when missing |
|---|---|
| `ota.enabled: true` | none (OTA simply off) |
| `ota_password` in `firmware/secrets.yaml` | `OTA disabled: no ota_password in firmware/secrets.yaml` |
| `wifi.enabled: true` | `OTA disabled: wifi.enabled is false` |

To use it on your own device:

1. `cp firmware/secrets.example.yaml firmware/secrets.yaml`, then set
   `ota_password` and, if needed, `wifi_ssid` and `wifi_password`.
2. Keep `wifi.enabled: true` and `ota.enabled: true` in `firmware/config.yaml`.
3. Build and flash once over USB. The build must not print
   `OTA disabled: ...`.
4. Once the board is on the same LAN, upload over WiFi. In
   `firmware/platformio_override.ini`:

   ```ini
   [env:<env>]
   upload_protocol = espota
   upload_port = display-hub.local   ; wifi.hostname, or the device IP
   upload_flags = --auth=<your ota_password>
   ```

   then run `firmware/.venv/bin/pio run -d firmware -e <env> -t upload`.

Behavior and limits:

- The OTA hostname is `wifi.hostname`. The password is compiled into the image.
  Do not distribute binaries built with a real `firmware/secrets.yaml`. The packager
  refuses them unless it is given `--allow-secrets`.
- A transfer runs inside `net::updateOta()`, so the app loop does not run during
  it. As it starts, the app shows the updating screen: the hub app pauses, and with the hub off the status screen shows `OTA UPDATING`.
  Presses during the transfer are never read. Success restarts the device. After
  a failed transfer, the app resets its gesture state and carries on.
- No rollback is implemented. A bad OTA image needs a USB reflash.
- The OTA image must fit the app partition. The packager rejects a `firmware.bin`
  that is larger than its app partition, so check the build's flash line and
  drop a module in `firmware/config.yaml` if needed.
- The `espota` commands above follow PlatformIO's conventions. They have not been
  run.

## Releases

A release is a tag `vX.Y.Z` pushed to GitHub, or the `Release` workflow run
manually with an existing tag. The workflow:

1. Rejects tags that are not a stable `vX.Y.Z`, and tags that already have a
   release.
2. Builds every env from `firmware/scripts/list_envs.py` with no `firmware/secrets.yaml`,
   so OTA is off.
3. Runs `firmware/scripts/check.sh` (native tests, Python tests and screenshots).
4. Runs `firmware/scripts/package_firmware.py --version <tag> --output web/public/firmware`.
5. Builds the site with `BASE_PATH=/<repo-name>/` and
   `SITE_URL=https://<owner>.github.io`, so a fork needs no edits.
6. Creates the GitHub Release with `index.json` and one `<board>.zip` per
   packaged board. It then deploys the site to GitHub Pages.

Prerequisite: in the repository settings, Pages must deploy from GitHub Actions.
That setting is not checked here. To cut a release, from a clean `main`, choose a
version that is not used yet:

```sh
git tag vX.Y.Z
git push origin vX.Y.Z
```

The release workflow has not been run. CI (`.github/workflows/ci.yml`) is
described in [testing.md](testing.md#ci-githubworkflowsciyml).
