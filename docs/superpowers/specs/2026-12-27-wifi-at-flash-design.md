# WiFi goes in with the firmware

## Intent

Setting up a board took two jobs: install the firmware, then connect again over USB and send it a WiFi network. Save a
network once, then one install leaves the board on that network. Pairing stays its own step with the 6 digit code.

## Approaches

- **A. A one-time handover (chosen by the user).** The install also writes the network to one sector the firmware does not
  otherwise use. The firmware moves it into its settings at the next boot and wipes the sector. Pairing is untouched.
- **B. Write the settings partition (NVS).** No firmware change, but it replaces the whole partition: pairing is lost, and
  it breaks the rule that an install never writes there.
- **C. Run the two old jobs behind one button.** Little work, but keeps the second connection that can fail.

## The handover

One 4096 byte sector at the start of the `spiffs` data partition (type 1, subtype 0x82). Every board has that partition
and nothing mounts it. The app finds it in the partition table it is about to write, never as a fixed address.

| Bytes | Value |
|---|---|
| 0 to 7 | `DHUBWIFI` |
| 8 | format version, 1 |
| 9 | length of the network name, 1 to 32 |
| 10 | length of the password, 0 or 8 to 64 |
| 11 | 0 |
| 12 on | name, then password, UTF-8, no terminators |
| next 4 | CRC-32 (IEEE) of everything before it, little-endian |
| the rest | 0xFF |

Both sides are tested against `firmware/test/wifi-handover-vectors.json`.

- **Firmware:** `beginWifi()` looks for a handover first. A valid one is saved to settings, password before name, and the
  sector is erased only after both are saved, so a power cut repeats the import and loses nothing. Anything else in the
  sector is left alone. The new network replaces the one saved before.
- **App:** the handover is one more part of the same write. A board without the partition is refused before it is touched.
- **Checking:** after the restart the app opens the port again and asks for the Improv state until the board says it is on
  the network. Installed but not joined is a result, not a failed install: WiFi can be set again without installing.
- **`dhub firmware flash`:** the only saved network is used unless `--network` or `--no-network` says otherwise, and is
  named before `--yes`. With several saved and neither option, it asks which.

## Constraints

Passwords never appear in arguments, output, logs, results or packaged firmware. The handover is plain text on the board
until its first boot; so is the network the firmware keeps. Improv stays, for later changes and the website's installer.
