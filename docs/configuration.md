# Configuration

Edit `firmware/config.yaml`, then rebuild. Before every build,
`firmware/scripts/platformio_config.py` runs `firmware/scripts/generate_config.py`.
It validates the file and writes
`firmware/.pio/build/<env>/generated/generated_config.h` (namespace `AppConfig`),
plus `FEATURE_*` and `BOARD_*` compiler defines. Firmware code never parses YAML
or key names. The generator needs PyYAML in the Python that runs PlatformIO
(`firmware/requirements.txt`).

## Rules

- Unknown keys, duplicate keys and wrong types are errors, reported with their
  path, for example `wifi.enabled: must be true or false`.
- Never put secrets in `firmware/config.yaml`. It is compiled into the firmware and
  copied into the published `index.json`.
- Only `project` is required. Every other section may be omitted and takes its
  default.
- A top-level `schema:` key adds project-specific sections
  ([Custom sections](#custom-sections)).

## Sections

Each built-in section is one module in `firmware/scripts/config/sections/`. The
table lists exactly the keys those modules accept.

| Key | Required | Default | Limits | Effect |
|---|---|---|---|---|
| `project.name` | yes | none | 1-32 characters after trimming spaces, printable ASCII only | `AppConfig::PROJECT_NAME`: serial log, splash screen, Improv device name |
| `project.tagline` | no | `""` | text, at most 120 characters | Not compiled in. Copied to `index.json` for the site |
| `project.description` | no | `""` | text, at most 500 characters | Not compiled in. Copied to `index.json` for the site |
| `wifi.enabled` | no | `false` | `true` or `false` | `FEATURE_WIFI`. The installer manifest then asks for Improv setup (15 s wait) |
| `wifi.hostname` | no | `esp32-device` | RFC 1123 label: 1-32 letters, digits or hyphens, not starting or ending with a hyphen | `AppConfig::WIFI_HOSTNAME`: the station hostname and the OTA hostname |
| `ota.enabled` | no | `false` | `true` or `false` | `FEATURE_OTA`, only when the conditions in [OTA gating](#ota-gating) hold |
| `display.enabled` | no | `false` | `true` or `false` | `FEATURE_DISPLAY`, only on a board with a display |
| `display.brightness` | no | `64` | integer 1-255 | `AppConfig::DISPLAY_BRIGHTNESS` |
| `hub.enabled` | no | `false` | `true` or `false` | `FEATURE_HUB`. Turned off again unless `wifi.enabled` and a display are also on. When on, the app runs the Display Hub instead of the status screen |
| `hub.port` | no | `7780` | integer 1-65535 | `AppConfig::HUB_PORT`: the port the hub listens on |
| `sd.enabled` | no | `false` | `true` or `false` | `FEATURE_SD`, only on a board row with an `sd` entry; ignored elsewhere |
| `gestures.debounce_ms` | no | `25` | integer 1-100 | `AppConfig::DEBOUNCE_MS` |
| `gestures.double_click_ms` | no | `250` | integer 50-1000 | `AppConfig::DOUBLE_CLICK_MS`: window for a second press |
| `gestures.long_press_ms` | no | `650` | integer 100-10000 | `AppConfig::LONG_PRESS_MS`: hold time for a long press |

`gestures` must satisfy `debounce_ms < double_click_ms < long_press_ms`.

The shipped `firmware/config.yaml` sets `project`, `wifi` (enabled, hostname
`display-hub`), `ota` (enabled), `display` (enabled, brightness 64), `sd`
(disabled), `hub` (enabled, port 7780) and `gestures` (the defaults above). OTA still stays out of the build
without a password in `firmware/secrets.yaml`.

There is no `ble`, `buttons` or key section. A key under one of those names is
rejected as an unknown field.

## OTA gating

OTA is compiled in only when all three hold:

| Condition | Warning when it fails |
|---|---|
| `ota.enabled: true` | none (OTA is simply off) |
| `ota_password` set in `firmware/secrets.yaml` | `OTA disabled: no ota_password in firmware/secrets.yaml` |
| `wifi.enabled: true` | `OTA disabled: wifi.enabled is false` |

The build prints the warning and carries on without OTA. CI and release builds
have no `firmware/secrets.yaml`, so they ship with OTA off. Setup steps are in
[flashing-and-ota.md](flashing-and-ota.md#ota-development-only).

## firmware/secrets.yaml

Copy `firmware/secrets.example.yaml` to `firmware/secrets.yaml`. The file is
gitignored. Only these keys are accepted, each a string. Any other key is an
error.

| Key | Use |
|---|---|
| `ota_password` | ArduinoOTA password. Emitted as `AppConfig::OTA_PASSWORD` only when OTA is compiled in |
| `wifi_ssid` | Development WiFi network. Used only when the device has no stored credentials |
| `wifi_password` | Development WiFi password, same rule |
| `weather_lat`, `weather_lon` | Desk clock example only. Quoted decimal degrees, both or neither. Checked by the example's own schema |

Values for the WiFi keys are compiled into your local image, so do not publish
a binary built with them. The packager refuses to package any build whose
`firmware/secrets.yaml` sets a value or whose OTA is compiled in, because `firmware.bin`
then holds those values in plaintext. `--allow-secrets` overrides this for a
deliberate local package ([flashing-and-ota.md](flashing-and-ota.md#package-locally)).
A malformed `firmware/secrets.yaml` is reported by line and column only, never with its
text. The packager writes no secret into a manifest or `index.json`.

## Per-env overrides

Set these in `firmware/platformio_override.ini` (gitignored; copy
`firmware/platformio_override.ini.example`) or in an env section of
`firmware/platformio.ini`:

| Option | Default | Meaning |
|---|---|---|
| `custom_board` | the env name | Row of `firmware/boards/boards.yaml` to use |
| `custom_config` | `firmware/config.yaml` | Config file for this env, relative to `firmware/` |

## Custom sections

A `schema:` module is loaded after the built-in sections. The path is relative
to the config file's folder. The module defines one section, or a `SECTIONS`
list of them. Each section has the same contract as the modules in
`firmware/scripts/config/sections/`:

| Name | Meaning |
|---|---|
| `KEY`, `REQUIRED`, `DEFAULT` | Top-level key, whether it must be present, value used when absent |
| `INCLUDES` | C++ includes added to the generated header |
| `validate(value, ctx)` | Return the validated value, or raise `ConfigError(path, message)` |
| `emit(cfg, ctx)` | Return lines placed inside `namespace AppConfig` |
| `features(cfg, ctx)` | Optional. Return `{FEATURE_X: bool}` |

`ctx` has `board_id`, `board`, `secrets`, `warnings` and `features`. The helpers
`fields`, `integer`, `boolean`, `cstr` and `ConfigError` are in
`firmware/scripts/config/core.py`. The desk clock example uses this mechanism:
see [firmware/examples/desk-clock/README.md](../firmware/examples/desk-clock/README.md).

## Generated defines

Per env, `firmware/scripts/platformio_config.py` defines `APP_BOARD_ID`,
`BOARD_LABEL` and `FIRMWARE_VERSION`. It also defines `BOARD_DRIVER_M5`,
`BOARD_DRIVER_LGFX` or `BOARD_DRIVER_XTEINK`, the button and touch counts
(`BOARD_BUTTON_COUNT`, `BOARD_PHYSICAL_BUTTONS`, `BOARD_TOUCH_ZONES`,
`BOARD_TOUCH_PADS`), and the other `BOARD_*` values that come from the board row
(pins, panel, touch, LED, display, battery and SD). Finally it defines each
`FEATURE_*` flag as 0 or 1.

`FIRMWARE_VERSION` is `git describe --tags --always`, or `0.0.0-dev` outside a
git checkout. The version is not stored in `firmware/config.yaml`.
