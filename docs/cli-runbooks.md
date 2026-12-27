# Command line runbooks

Step-by-step jobs for `dhub`, for people and for AI agents. Each one says what
you need, what to run, how to check it and how to undo it. For how `dhub` works,
access and security, see [cli.md](cli.md). For the rules an agent follows, run
`dhub guide`.

Names in the examples, such as `Kitchen`, are made up. Use your own.

| Job | Runbook |
|---|---|
| Start using `dhub`, or connect an AI agent | [1](#1-connect-a-computer-and-an-agent) |
| Ask an agent for something | [2](#2-ask-an-agent) |
| Make a screen and put it on a display | [3](#3-make-a-screen-and-play-it) |
| Change a screen and be able to go back | [4](#4-change-a-screen-safely) |
| Show a value from a script, such as a build result | [5](#5-show-live-text-from-a-script) |
| Prepare and pair a new board | [6](#6-prepare-and-pair-a-new-board) |
| Pair a display that is already on WiFi | [7](#7-pair-a-display-that-is-on-wifi) |
| Fix a display that shows nothing new | [8](#8-a-display-is-offline-or-stuck) |
| Fix `dhub` itself | [9](#9-dhub-does-not-work) |
| Save everything, and put it back | [10](#10-back-up-and-restore-the-library) |
| Try things without touching your own setup | [11](#11-try-things-in-a-separate-profile) |

## 1. Connect a computer and an agent

1. In the app, open **Settings**, find **Command line** and turn it on.
2. Choose **Read only** if the agent should only look. Choose **Full control** if
   it should make changes.
3. Run the command shown under **Connect this computer** in a terminal.
4. For an agent other than Claude Code, paste the line under **Tell any other AI
   agent** into its chat.

Check:

    dhub status

It prints the app's version, your access and your displays. If it does not, see
[9](#9-dhub-does-not-work).

Undo: `dhub setup --remove`, then turn the command line off in Settings.

## 2. Ask an agent

Say what should be on the screen, which display it is for, and what must not
change. Some requests that work well:

- "Make a screen for the kitchen display with a big clock, today's weather and
  the date. Show me the preview before you play it."
- "Add the new screen to the playlist the desk display plays, for 30 seconds."
- "The headlines on the hallway display are cut off. Fix it on a copy."
- "Which displays are offline, and what was each one playing?"

What to expect from the agent:

- It shows or describes a preview before it says a screen is done.
- It asks you before it deletes, unpairs or flashes anything.
- It asks you which board you have, and for the 6 digit code on a display.
- It never asks for your WiFi password in the chat. You type that into
  `dhub wifi save <name>` or into the app.

If you only want advice, set the access to **Read only**. The app then refuses
every change, whatever the agent tries.

## 3. Make a screen and play it

    dhub screens list                          # pick a name that is not there
    dhub screens create Breakfast --layout hero
    dhub help screens set                      # every widget and its options
    dhub screens set Breakfast 1 clock
    dhub screens set Breakfast 2 weather --option detail=simple
    dhub screens set Breakfast 3 date
    dhub screens preview Breakfast --out breakfast.png --display Kitchen

If the name is taken, `create` picks another, such as `Breakfast 2`, and says so.
Use that name in the next steps, or you change the older screen.

Open `breakfast.png`. If the weather has no place yet, set one and draw it again:

    dhub settings set location="Lisbon"
    dhub refresh

Then play it. `dhub displays list` shows which playlist a display has now.

    dhub playlists create "Kitchen day" Breakfast --seconds 60
    dhub displays playlist Kitchen "Kitchen day"

Check: `dhub displays list` shows **Breakfast** under **Showing**.

Undo: `dhub displays playlist Kitchen <the playlist it had>`.

## 4. Change a screen safely

Keep a copy first:

    dhub screens show Breakfast --json > breakfast-before.json

Make the change, preview it, and look at the picture. A display that is showing
the screen changes at once. To work out of sight, change a copy instead:

    dhub screens duplicate Breakfast --name "Breakfast new"
    dhub screens theme "Breakfast new" light
    dhub screens preview "Breakfast new" --out new.png --display Kitchen

Undo a change:

    dhub screens save breakfast-before.json

The file holds the screen's id, so saving it replaces that screen and leaves the
playlists alone. If the screen was deleted, this brings it back, but you have to
add it to its playlists again.

## 5. Show live text from a script

A script can keep a text widget up to date, for example with a build result, a
queue length or a temperature. Make the screen once:

    dhub screens create Build
    dhub screens set Build 1 text --option text="Waiting"
    dhub playlists add "Kitchen day" Build --seconds 30

Then have the script set only the text. Other options stay as they are.

```sh
#!/bin/sh
# Shows whether the last build passed. Give it the result as the first argument.
"$HOME/.local/bin/dhub" screens set Build 1 text --option "text=Build $1" >/dev/null
code=$?
[ "$code" -eq 3 ] && exit 0   # the app is not running: nothing to update
exit "$code"
```

- Use the full path to `dhub` in cron and systemd jobs. Their PATH is short.
- The job has to run as the user who runs the app.
- Set the text when it changes, not every second: each change is drawn and sent.
- In scripts, use ids from `--json` instead of names, so a rename breaks nothing.
- Do not send anything private. Everyone in the room can read it.

To react to changes instead, `dhub watch --json` prints one JSON line for each.

## 6. Prepare and pair a new board

You need the board, a USB **data** cable and to be next to it. Know which board
it is: similar boards share a chip, and the wrong firmware may not start. Read
[flashing-and-ota.md](flashing-and-ota.md#from-the-app-or-dhub) for the checks.
Flashing this way has not been tried on a real board yet; see [TODO.md](../TODO.md).

1. Save your WiFi network once. It asks for the password without showing it.

       dhub wifi save "Home network"

2. Find the board's id and the port. If you are not sure about the port, unplug
   the board, list again and see which one is gone.

       dhub firmware boards
       dhub firmware ports

3. Run it without `--yes` first. It says what it would do, including the network
   it will write, and changes nothing. With one saved network you can leave out
   `--network`; `--no-network` skips WiFi.

       dhub firmware flash --port ttyACM0 --board cyd --network "Home network"

4. Read the board, the port and the network in that message. If all are right,
   add `--yes`. The backup is the slow part. Do not unplug the board. Add
   `--no-backup` only when the board already runs Display Hub. Keep the backup
   for a board that still runs its maker's firmware.

       dhub firmware flash --port ttyACM0 --board cyd --network "Home network" --yes

5. Note where the backup is. Check the WiFi line in the result. If it says the
   board did not join, do not flash again: see the table below. Then pair the display,
   as in [7](#7-pair-a-display-that-is-on-wifi).

If something goes wrong:

| What you see | What to do |
|---|---|
| The port could not be opened | Close serial monitors and other flashing tools. On Linux your user may need to be in the `dialout` group |
| The board did not answer | Hold BOOT, press RESET, let go, and try again |
| Firmware is for another chip | It is a different board. Nothing was changed. Choose the right one |
| The backup does not match the board | Nothing was changed. Try another cable or USB port |
| Flashing worked, but the board did not join WiFi | Do not flash again. Run `dhub wifi setup --port ttyACM0 --network "Home network"` |
| The board could not join the network | Check the name and password. These boards need 2.4 GHz WiFi |
| It was stopped or unplugged while writing | Flash it again. The board does not start until then |

## 7. Pair a display that is on WiFi

    dhub displays found
    dhub displays pair 192.168.1.50

The display shows a 6 digit code. Read it from the display itself, then:

    dhub displays pair --code 123456 --name Kitchen --playlist "Kitchen day"

Check: `dhub displays list` shows it **Online**. If you have several, make it say
its name: `dhub displays identify Kitchen`.

- **It is not in the list:** the display and the computer must be on the same
  network, and some networks block discovery. Use the address from your router.
- **The code expired:** start again with the address.

Undo: `dhub displays remove Kitchen --yes`.

## 8. A display is offline or stuck

    dhub displays list

| Link | Do this |
|---|---|
| Online | Look at **Playlist** and **Showing**. With `none`, choose a playlist: `dhub displays playlist Kitchen "Kitchen day"`. To see it change now, run `dhub displays next Kitchen` |
| Connecting | Wait a moment and list again |
| Offline | Check its power and WiFi, and that the computer is on the same network. It reconnects by itself. Changes you make meanwhile are kept |
| Needs pairing again | The display or the app forgot the other. Pair it as in [7](#7-pair-a-display-that-is-on-wifi) |

If the display is online but the picture is wrong, preview the screen with
`--display`. If the preview is wrong too, the screen is the problem, not the
display. For old weather or headlines, run `dhub refresh`.

## 9. dhub does not work

| What you see | What to do |
|---|---|
| `dhub: command not found` | `~/.local/bin` is not on your PATH, or setup was not run. Run the command from **Settings > Command line** again |
| Cannot reach Display Hub (exit code 3) | Start the app with `dhub open`, or `pnpm dev` from a checkout. Then turn on **Settings > Command line** |
| It is running, but still cannot be reached | The app may use another data folder. `DISPLAY_HUB_DATA_DIR` must be the same for both |
| The command line is read only | Change the access in Settings, if you want to allow changes |
| `setup` says a file is not its own | Something else is at that path. Move it away and run setup again |
| Exit code 2 | The command was typed wrong or needs `--yes`. See `dhub help <command>` |

## 10. Back up and restore the library

Screens, playlists, displays and settings are in `library.json` in the data
folder ([where it is](cli.md#data-folder-firmware-folder-and-a-second-profile)).
The app writes it a moment after each change, so wait a few seconds after your
last one. Then copy it. The app can stay open:

    cp ~/.config/"Display Hub"/library.json ~/library-backup.json

To restore, **quit the app first**, from its tray icon. Closing the window is
not enough, and a running app writes over the file. Then copy it back and start
the app.

Pairing keys and WiFi passwords are in other files and are tied to this
computer's keyring. On another computer, pair the displays again.

## 11. Try things in a separate profile

For developers, and for agents that work on this repository. This runs a second
app with its own data and pretend displays, so nothing touches your own library
or a real board. Run each block in its own terminal, from the repository root.

Pretend displays, with a fixed pairing code:

    pnpm install
    pnpm sim cyd stopwatch --no-mdns --port 7800 --code 424242

The app. The settings file turns the command line on without a click:

    export DISPLAY_HUB_DATA_DIR=/tmp/hub-test
    mkdir -p "$DISPLAY_HUB_DATA_DIR"
    echo '{"enabled":true,"access":"full"}' > "$DISPLAY_HUB_DATA_DIR/cli.json"
    pnpm dev

`dhub`, with the same data folder:

    export DISPLAY_HUB_DATA_DIR=/tmp/hub-test
    pnpm build
    pnpm cli displays pair 127.0.0.1:7800
    pnpm cli displays pair --code 424242 --name Test
    pnpm cli status

- The demo page at `http://127.0.0.1:7790/` shows what each pretend display got.
- Run `pnpm build` again after you change `apps/desktop/cli`.
- `dhub firmware` and `dhub wifi setup` still see real USB ports in a test
  profile. Do not flash a board unless its owner named it.
- Stop both with Ctrl-C and delete `/tmp/hub-test` when you are done.
