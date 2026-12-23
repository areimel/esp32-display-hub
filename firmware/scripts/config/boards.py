"""Board table lookup and the compiler defines derived from it."""
import subprocess

from config.core import ConfigError, load_yaml
from config.board_schema import validate_board


def load_boards(path):
    return load_yaml(path)


def select_board(boards, board_id):
    if board_id not in boards:
        raise ConfigError("custom_board", f"unknown board {board_id!r}; known: {sorted(boards)}")
    return validate_board(board_id, boards[board_id])


def firmware_version(cwd):
    try:
        out = subprocess.run(["git", "describe", "--tags", "--always"], cwd=cwd, capture_output=True,
                             text=True, timeout=10, check=True).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        out = ""
    return out or "0.0.0-dev"


def _pin_list(pins):
    return "{" + ",".join(map(str, pins)) + "}"


def _flatten(prefix, value, out):
    """Append (BOARD_<PATH>, int) for nested ints/bools and {a,b} for pin lists; a `type: foo`
    becomes ..._TYPE_FOO 1."""
    for key, item in value.items():
        name = f"{prefix}_{key.upper()}"
        if isinstance(item, dict):
            _flatten(name, item, out)
        elif key == "type":
            out.append((f"{prefix}_TYPE_{item.upper()}", 1))
        elif isinstance(item, (bool, int)):
            out.append((name, int(item)))
        elif isinstance(item, list):
            out.append((name, _pin_list(item)))


def physical_buttons(board):
    return board.get("buttons") or len(board.get("button_pins", [])) + len(board.get("touch_pads", []))


def button_count(board):
    """Physical buttons plus touch zones, which act as extra buttons."""
    return physical_buttons(board) + board.get("touch_zones", 0)


def hold_buttons(board):
    """Leading buttons that form the hold-at-boot chord: both on a two-button board, the first
    alone where the others cannot be pressed together (touch zones, ADC button ladders)."""
    physical = physical_buttons(board)
    return 1 if board.get("touch_zones", 0) or physical > 2 else physical


def board_defines(board_id, board, features, version):
    """Return ([(name, str)], [(name, value)]) for CPPDEFINES.

    Strings are quoted by the caller; `plain` values are numbers or bare tokens."""
    pins = board.get("button_pins", [])
    led = board.get("led") or {}
    display = board.get("display") or {}
    zones = board.get("touch_zones", 0)
    pads = board.get("touch_pads", [])
    power = (board.get("panel") or {}).get("power") or {}
    defines = [("APP_BOARD_ID", board_id), ("BOARD_LABEL", board["label"]), ("FIRMWARE_VERSION", version)]
    plain = [(f"BOARD_DRIVER_{board['driver'].upper()}", 1),
             ("BOARD_BUTTON_COUNT", button_count(board)),
             ("BOARD_PHYSICAL_BUTTONS", physical_buttons(board)), ("BOARD_TOUCH_ZONES", zones),
             ("BOARD_HOLD_BUTTONS", hold_buttons(board)),
             ("BOARD_HAS_TOUCH", int(bool(board.get("touch"))))]
    if pins:
        plain.append(("BOARD_BUTTON_PINS", _pin_list(pins)))
    if pads:
        plain.append(("BOARD_TOUCH_PAD_PINS", _pin_list(pads)))
    plain.append(("BOARD_TOUCH_PADS", len(pads)))
    if not power:  # a panel.power row is flattened below as BOARD_PANEL_POWER_PIN / _ACTIVE_HIGH
        plain += [("BOARD_PANEL_POWER_PIN", -1), ("BOARD_PANEL_POWER_ACTIVE_HIGH", 0)]
    plain += [("BOARD_LED_PIN", led.get("pin", -1)), ("BOARD_LED_RGB", int(led.get("rgb", False))),
              ("BOARD_LED_ACTIVE_LOW", int(led.get("active_low", False))),
              ("BOARD_HAS_DISPLAY", int(bool(display))),
              ("BOARD_DISPLAY_W", display.get("width", 0)), ("BOARD_DISPLAY_H", display.get("height", 0)),
              ("BOARD_DISPLAY_ROUND", int(display.get("round", False))),
              ("BOARD_DISPLAY_MONO", int(display.get("mono", False))),
              ("BOARD_HAS_BATTERY", int(board.get("battery", False))),
              ("BOARD_HAS_SD", int(bool(board.get("sd")))), ("BOARD_ROTATION", board.get("rotation", 0))]
    if "m5_board" in board:
        plain.append(("BOARD_M5_BOARD", board["m5_board"]))  # bare enumerator token
    for key in ("panel", "touch", "sd"):
        _flatten(f"BOARD_{key.upper()}", board.get(key) or {}, plain)
    plain += [(name, int(on)) for name, on in sorted(features.items())]
    return defines, plain


def unused_libs(board, features):
    """Project libraries this build must not link. PlatformIO's dependency finder ignores
    #if, so an optional module's includes (SD, SPI) would otherwise cost flash on every env."""
    libs = [] if features.get("FEATURE_SD") else ["storage"]
    return libs if board["driver"] == "xteink" else libs + ["epd"]
