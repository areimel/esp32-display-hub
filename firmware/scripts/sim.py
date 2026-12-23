"""Build env:sim and render every display board's screens to PNG in .pio/sim/.

Usage: python scripts/sim.py [--check-baseline] [board-id ...]   (default: every board with a display)
       python scripts/sim.py --models [model-id ...]   (preview-only devices, see below)
       python scripts/sim.py --clock [board-id ...]    (desk clock faces, default: CLOCK_BOARDS)
Exits non-zero unless each expected PNG exists with the board's width and height.
--check-baseline also requires .pio/sim/sticks3-*.png to equal sim/baseline/*.png byte for byte.
--models renders the status screen of every web/models/<id>/model.yaml that is not a board id
and has a `screen: {pixels: [w, h], round?, mono?}` key, to docs/hardware/screens/<id>-status.png.
--clock builds env:sim-clock and writes the examples/desk-clock faces to .pio/sim/clock/.
"""
import os
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]  # firmware/
REPO = ROOT.parent  # web/ and docs/ live here
sys.path.insert(0, str(ROOT / "scripts"))

from config.boards import load_boards  # noqa: E402

SCREENS = ("status", "setup", "connecting", "pairing", "identify", "updating", "splash", "hold", "fatal")
MODELS_DIR = REPO / "web/models"
SCREENS_DIR = REPO / "docs/hardware/screens"
MODEL_BUILD_BOARD = "sticks3"  # generic 240x135 build; geometry and flags are program arguments
CLOCK_BOARDS = ("nmtv", "nerdstick")  # the boards with a <id>-clock env
MAX_PIXELS = 4096


def display_size(board):
    """(width, height, round, mono) or None. `display: true` is the legacy 240x135 panel."""
    d = board.get("display")
    if not d:
        return None
    if d is True:
        return 240, 135, False, False
    return d["width"], d["height"], bool(d.get("round", False)), bool(d.get("mono", False))


def model_screen(data):
    """(width, height, round, mono) from a parsed model.yaml, None without `screen`; ValueError if invalid."""
    screen = data.get("screen") if isinstance(data, dict) else None
    if screen is None:
        return None
    if not isinstance(screen, dict):
        raise ValueError("screen must be a mapping")
    for key in screen.keys() - {"pixels", "round", "mono"}:
        raise ValueError(f"unknown screen key {key!r}")
    pixels = screen.get("pixels")
    if (not isinstance(pixels, list) or len(pixels) != 2
            or not all(type(n) is int and 0 < n <= MAX_PIXELS for n in pixels)):
        raise ValueError(f"screen.pixels must be [width, height], integers 1..{MAX_PIXELS}")
    flags = [screen.get(k, False) for k in ("round", "mono")]
    if not all(isinstance(f, bool) for f in flags):
        raise ValueError("screen.round and screen.mono must be true or false")
    if flags[0] and pixels[0] != pixels[1]:
        raise ValueError("a round screen must be square")
    return pixels[0], pixels[1], flags[0], flags[1]


def discover_models(models_dir, board_ids, only=()):
    """({id: (w, h, round, mono)}, [message], [error]) for each model folder that can be rendered.

    Board ids and models without a `screen` key are skipped with a message; invalid
    model.yaml files and unknown ids in `only` are errors."""
    found, notes, errors = {}, [], []
    ids = sorted(p.parent.name for p in Path(models_dir).glob("*/model.yaml"))
    for model_id in only:
        if model_id not in ids:
            errors.append(f"{model_id}: no web/models/{model_id}/model.yaml")
    for model_id in ids:
        if only and model_id not in only:
            continue
        if model_id in board_ids:
            notes.append(f"{model_id}: is a board, skipped (boards.yaml is its source)")
            continue
        try:
            data = yaml.safe_load((Path(models_dir) / model_id / "model.yaml").read_text(encoding="utf-8"))
            size = model_screen(data)
        except (OSError, yaml.YAMLError, ValueError) as exc:
            errors.append(f"{model_id}: invalid model.yaml: {exc}")
            continue
        if size is None:
            notes.append(f"{model_id}: no screen key, skipped")
        else:
            found[model_id] = size
    return found, notes, errors


def png_size(path):
    data = Path(path).read_bytes()[:24]
    if data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
        raise ValueError("not a PNG")
    return struct.unpack(">II", data[16:24])


def check_png(path, size):
    """Print and return whether `path` is a PNG of `size` (width, height)."""
    try:
        got = png_size(path)
    except (OSError, ValueError) as exc:
        print(f"FAIL {path.relative_to(ROOT)}: {exc}")
        return False
    ok = got == tuple(size)
    print(f"{'ok  ' if ok else 'FAIL'} {path.relative_to(ROOT)} {got[0]}x{got[1]}"
          + ("" if ok else f" (expected {size[0]}x{size[1]})"))
    return ok


def pio_command():
    beside = Path(sys.executable).with_name("pio")
    return str(beside) if beside.exists() else (shutil.which("pio") or "pio")


def check_baseline(out):
    """Count sticks3 PNGs that differ from sim/baseline (240x135 must never change)."""
    failures = 0
    for want in sorted((ROOT / "sim/baseline").glob("sticks3-*.png")):
        got = out / want.name
        same = got.exists() and got.read_bytes() == want.read_bytes()
        failures += not same
        print(f"{'same' if same else 'DIFF'} {want.name} vs sim/baseline")
    return failures


def build_sim(board_id, label=None, target="sim"):
    """Build env:<target> for a board row; `label` replaces BOARD_LABEL (the footer text)."""
    env = dict(os.environ, SIM_BOARD=board_id)
    if label:
        env["PLATFORMIO_BUILD_FLAGS"] = f'"-DBOARD_LABEL=\\"{label}\\""'
    build = subprocess.run([pio_command(), "run", "-e", target], cwd=ROOT, env=env,
                           capture_output=True, text=True)
    if build.returncode:
        print(build.stdout[-3000:], build.stderr[-3000:], file=sys.stderr)
    return not build.returncode


def run_sim(sim_id, size, out, target="sim"):
    """Run the built program for `sim_id` at `size`; PNGs land in `out` as <sim_id>-<screen>.png."""
    for stale in out.glob(f"{sim_id}-*.png"):
        stale.unlink()
    width, height, rnd, mono = size
    run = subprocess.run([str(ROOT / ".pio/build" / target / "program"), sim_id, str(width), str(height),
                          str(int(rnd)), str(int(mono)), str(out)], cwd=ROOT)
    if run.returncode:
        print(f"{sim_id}: program exited {run.returncode}")
    return not run.returncode


def render_models(only):
    """--models: status screens of the preview-only devices. Returns the failure count."""
    boards = load_boards(ROOT / "boards/boards.yaml")
    models, notes, errors = discover_models(MODELS_DIR, boards, only)
    for line in notes + errors:
        print(line)
    failures = len(errors)
    out = ROOT / ".pio" / "sim" / "models"
    out.mkdir(parents=True, exist_ok=True)
    for model_id, size in models.items():
        if not build_sim(MODEL_BUILD_BOARD, model_id):
            print(f"{model_id}: build failed")
            failures += 1
            continue
        failures += not run_sim(model_id, size, out)
        png = out / f"{model_id}-status.png"
        if not check_png(png, size[:2]):
            failures += 1
            continue
        shutil.copyfile(png, SCREENS_DIR / png.name)
        print(f"     copied to {(SCREENS_DIR / png.name).relative_to(REPO)}")
    return failures


def render_clock(wanted):
    """--clock: every desk clock face for each board. Returns the failure count."""
    boards = load_boards(ROOT / "boards/boards.yaml")
    out = ROOT / ".pio" / "sim" / "clock"
    out.mkdir(parents=True, exist_ok=True)
    failures = 0
    for board_id in wanted or CLOCK_BOARDS:
        size = display_size(boards[board_id])
        if not size:
            print(f"{board_id}: no display, skipped")
            continue
        if not build_sim(board_id, target="sim-clock"):
            print(f"{board_id}: build failed")
            failures += 1
            continue
        failures += not run_sim(board_id, size, out, target="sim-clock")
        shots = sorted(out.glob(f"{board_id}-*.png"))  # sim/clock_main.cpp names them
        failures += not shots
        failures += sum(not check_png(png, size[:2]) for png in shots)
    return failures


def main(argv):
    if "--models" in argv:
        return 1 if render_models([a for a in argv if a != "--models"]) else 0
    if "--clock" in argv:
        return 1 if render_clock([a for a in argv if a != "--clock"]) else 0
    baseline = "--check-baseline" in argv
    argv = [a for a in argv if a != "--check-baseline"]
    boards = load_boards(ROOT / "boards/boards.yaml")
    wanted = argv or [b for b in boards if display_size(boards[b])]
    out = ROOT / ".pio" / "sim"
    out.mkdir(parents=True, exist_ok=True)
    failures = 0
    for board_id in wanted:
        size = display_size(boards[board_id])
        if not size:
            print(f"{board_id}: no display, skipped")
            continue
        if not build_sim(board_id):
            print(f"{board_id}: build failed")
            failures += 1
            continue
        failures += not run_sim(board_id, size, out)
        failures += sum(not check_png(out / f"{board_id}-{screen}.png", size[:2]) for screen in SCREENS)
    if baseline:
        failures += check_baseline(out)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
