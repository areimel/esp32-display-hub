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
| Make a widget and put it on a display | [3](#3-make-a-widget-and-show-it) |
| Change a widget and be able to go back | [4](#4-change-a-widget-safely) |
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

Say what the display should show, which display it is for, and what must not
change. Some requests that work well:

- "Make a page for the kitchen display with a big clock, today's weather and
  the date. Show me the preview before you play it."
- "Add the new page to the playlist the desk display plays, for 30 seconds."
- "Show only the clock on the hallway display, in light colours."
- "The headlines on the hallway display are cut off. Fix it on a copy."
- "Which displays are offline, and what was each one playing?"

What to expect from the agent:

- It shows or describes a preview before it says a change is done.
- It asks you before it deletes, unpairs or flashes anything.
- It asks you which board you have, and for the 6 digit code on a display.
- It never asks for your WiFi password in the chat. You type that into
  `dhub wifi save <name>` or into the app.

If you only want advice, set the access to **Read only**. The app then refuses
every change, whatever the agent tries.

## 3. Make a widget and show it

    dhub widgets list                          # pick names that are not there
    dhub help widgets create                   # every type and its options
    dhub widgets create clock --name "Breakfast clock"
    dhub widgets create weather --name "Breakfast weather" --option detail=simple
    dhub widgets create date --name "Breakfast date"

If a name is taken, `create` picks another, such as `Breakfast clock 2`, and says
so. Use that name in the next steps, or you change the older widget.

`dhub displays list` shows what a display has now under **Showing**. Note it.
To show one widget by itself:

    dhub displays playlist Kitchen --widget "Breakfast clock"

To show several on one page, make a playlist, add a page and fill its cells. In
`hero`, cell 1 is the large one.

    dhub playlists create "Kitchen day"
    dhub playlists page "Kitchen day" --layout hero --seconds 60
    dhub playlists cell "Kitchen day" 1 1 "Breakfast clock"
    dhub playlists cell "Kitchen day" 1 2 "Breakfast weather"
    dhub playlists cell "Kitchen day" 1 3 "Breakfast date"
    dhub playlists preview "Kitchen day" 1 --out breakfast.png --display Kitchen

`create` prints another name, such as `Kitchen day 2`, if that one is taken.

Open `breakfast.png`. If the weather has no place yet, set one and draw it again:

    dhub settings set location="Lisbon"
    dhub refresh

The place is shared by every widget, so ask before changing one that is set.
Then play it:

    dhub displays playlist Kitchen "Kitchen day"

Check: `dhub displays list` shows **Kitchen day** under **Showing**.

Undo: `dhub displays playlist Kitchen <the playlist it had>`, or
`--widget <the widget it had>`, or `none`.

## 4. Change a widget safely

A widget can be on many pages and displays, and they all change at once. See
where it is used, in the **Used in** column, and keep a copy first:

    dhub widgets list
    dhub widgets show "Breakfast clock" --json > clock-before.json

Make the change, preview it, and look at the picture. To work out of sight, or
to change only one place, change a copy instead:

    dhub widgets duplicate "Breakfast clock" --name "Breakfast clock new"
    dhub widgets set "Breakfast clock new" --option face=analog
    dhub widgets preview "Breakfast clock new" --out new.png --display Kitchen

Put the copy where it is wanted with `dhub playlists cell`.

Undo a change:

    dhub widgets save clock-before.json

The file holds the widget's id, so saving it replaces that widget and leaves the
pages alone. If the widget was deleted, this brings it back, but the cells it was
in stay empty, and pages left empty are gone. Fill them again.

## 5. Show live text from a script

A script can keep a text widget up to date, for example with a build result, a
queue length or a temperature. Make the widget once and add it as a page:

    dhub widgets create text --name Build --option text="Waiting"
    dhub playlists add "Kitchen day" Build --seconds 30

If `create` prints another name, use that one. Then have the script set only the text. Other options stay as they are.

```sh
#!/bin/sh
# Shows whether the last build passed. Give it the result as the first argument.
"$HOME/.local/bin/dhub" widgets set Build --option "text=Build $1" >/dev/null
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
Flashing this way has been tried on one NM-TV-154; see [TODO.md](../TODO.md).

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

`--widget <widget>` in place of `--playlist` shows one widget by itself.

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
| Online | Look at **Showing**. With nothing there, choose a playlist or a widget: `dhub displays playlist Kitchen "Kitchen day"`. On a playlist with more than one page, `dhub displays next Kitchen` makes it change now |
| Connecting | Wait a moment and list again |
| Offline | Check its power and WiFi, and that the computer is on the same network. It reconnects by itself. Changes you make meanwhile are kept |
| Needs pairing again | The display or the app forgot the other. Pair it as in [7](#7-pair-a-display-that-is-on-wifi) |

If the display is online but the picture is wrong, preview the widget or the
page with `--display`. If the preview is wrong too, the content is the problem,
not the display. For old weather or headlines, run `dhub refresh`.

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

Widgets, playlists, displays and settings are in `library.json` in the data
folder ([where it is](cli.md#data-folder-firmware-folder-and-a-second-profile)).
The app writes it a moment after each change, so wait a few seconds after your
last one. Then copy it. The app can stay open:

    cp ~/.config/"Display Hub"/library.json ~/library-backup.json

To restore, **quit the app first**, from its tray icon. Closing the window is
not enough, and a running app writes over the file. Then copy it back and start
the app.

The first time the app reads a library from an older version, it converts it and
keeps the original beside it as `library.v1.json`.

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
