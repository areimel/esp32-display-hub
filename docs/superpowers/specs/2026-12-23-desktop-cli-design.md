# Desktop CLI (`dhub`), firmware flashing and saved networks design

Approved 2026-12-23 (plan reviewed by the owner in session).

**Intent.** Let people, scripts and AI agents do everything a desktop user can,
for developing and testing the project and for everyday use. Let the app and the
CLI prepare a new board: flash it, put it on WiFi, pair it.

**Goals.** Parity with the studio; changes made by the CLI appear live in the
studio; off until the user turns it on; no Node, Python or npm package needed by
users; one flasher and one WiFi setup shared by the app and the CLI.
**Non-goals.** An MCP server, an npm package, remote access, Windows and macOS.
**Anti-goals.** A second engine; a CLI that can raise its own access; showing or
logging a WiFi password.

Flashing from the app was a non-goal of the
[MVP design](2026-12-23-display-hub-design.md). This design brings it in scope.

## Approaches

1. **Thin CLI over a Unix socket owned by the app (chosen).** One engine, no
   network port, and access limited to the user's account by file permissions.
2. A CLI with its own engine. It would compete with the app for the library file
   and the display connections.
3. MCP only. No use to scripts, tests or people. It can be added later over the
   same socket.

## CLI

- The socket sits in the app's data folder, so `DISPLAY_HUB_DATA_DIR` selects the
  same profile for both. Requests go through the same validated `dispatch` as the
  studio's IPC, plus host actions the studio does in the page: preview, picture
  import, open.
- Settings are on/off and full or read-only access. The app enforces them. They
  live in their own file, not the library, and no socket call can change them.
- Commands that delete, unpair or flash need `--yes`.
- `--json` on every command; exit codes separate failure, wrong usage and an app
  that cannot be reached.
- The CLI ships in the `.deb` and runs on the app's own runtime. `dhub setup`
  links it into `~/.local/bin` and installs a Claude Code skill. `dhub guide`
  prints the same instructions for other agents.
- If a person and an agent edit the same screen, the last save wins.

## Flashing

- A hidden app page runs `esptool-js` over Web Serial for both callers. Main picks
  the port, so the page never chooses a device.
- Firmware is the packager's output, bundled in the `.deb`. Boards the packager
  skips (`installer: false`, the X4) are therefore never offered.
- Before writing: part hashes, chip family and flash size are checked. The board
  must be named by the user, because similar boards share a chip.
- A backup is on by default and private to the user. Erase is separate and off by
  default. Without erase, nothing is written inside the NVS partition.

## WiFi and saved networks

- The Improv session moves to the same hidden page.
- Networks are stored in their own private file, encrypted by the OS when it can,
  like device tokens. Without a keyring the user is warned before saving.
- Passwords are typed at a hidden prompt or piped in, never passed as arguments.
  No call returns one: callers use a saved network by name.

## Left to the builder

File layout, message framing, command wording and the look of the new UI, within
the limits in `AGENTS.md`. Hardware behaviour stays pending until it is observed
and recorded in `TODO.md`.
