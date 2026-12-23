# sim: host screenshots of the display code

Compiles the unmodified `lib/display` and `src/HubView.cpp` on the host
against M5GFX's software renderer (no SDL, no window, no device) and writes PNGs
of the hub screens (`status` is the ready, waiting screen; setup, connecting, pairing, identify,
updating) plus splash, hold and fatal. Layout only: it says nothing about
panel colours, brightness, refresh or touch.

    .venv/bin/python scripts/sim.py [board-id ...]   # PNGs land in .pio/sim/

It builds `env:sim` once per board that has a display in `boards/boards.yaml`
(board chosen by `SIM_BOARD`, version fixed to `0.0.0-sim`), runs
`program <board-id> <w> <h> <round> <mono> <outdir>`, and fails unless every PNG
has the board's size. `sim/include/PngScreen.h` implements `display::Screen` by PNG-encoding the
canvas (round panels get a mid-grey mask outside the circle), `sim/include/M5GFX.h`
only supplies `M5Canvas`, and `scripts/sim_build.py` drops `M5GFX.cpp` from the stock library.
Mono boards show the single splash frame and rate-limited pushes (`Display::tick`).

## Desk clock faces: `--clock`

    .venv/bin/python scripts/sim.py --clock [board-id ...]   # default: nmtv nerdstick

Builds the host-only `env:sim-clock` and writes every face of
[examples/desk-clock](../examples/desk-clock/README.md), plus `-syncing`,
`-longest` and a few other states, to `.pio/sim/clock/`. `sim/clock_main.cpp`
holds the sample data; the PNG-encoding screen it shares with `sim/main.cpp` is
in `sim/include/PngScreen.h`. Layout only, like the other screenshots.

## Preview-only devices: `--models`

    .venv/bin/python scripts/sim.py --models [model-id ...]

Renders the status screen of every `web/models/<id>/model.yaml` that has
`screen: {pixels: [w, h], round: false, mono: false}` (round and mono optional; a
round screen must be square) and writes `docs/hardware/screens/<id>-status.png`
(`web/` and `docs/` are at the repository root, one level above `firmware/`).
Ids that are boards in `boards/boards.yaml` are skipped (the board table stays their
source), as are models without a `screen` key; invalid files and unknown ids given
on the command line fail the run. Other screens go to `.pio/sim/models/` only.
Each model is built as `SIM_BOARD=sticks3` (a generic build; size and flags are
program arguments) with `BOARD_LABEL` set to the model id through
`PLATFORMIO_BUILD_FLAGS`, so the footer shows the id, not "M5Stack Stick-S3".
The header shows the project name from `config.yaml`. Like the board PNGs, these are layout only.

`sim/baseline/` holds the 240x135 sticks3 PNGs from before the layout refactor;
`scripts/sim.py --check-baseline` fails unless the sticks3 PNGs still match them byte for byte.
