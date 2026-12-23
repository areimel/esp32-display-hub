"""Strict, table-driven validation of one boards.yaml row.

A schema maps key -> (kind, required). Kinds: int, bool, str, ("enum", values),
"pins" (list of ints) or a nested schema dict. Errors name the dotted key path,
e.g. boards.cyd2usb.panel.spi.sck.
"""
import re

from config.core import ConfigError

CHIPS = ("ESP32", "ESP32-S3", "ESP32-C3")
DRIVERS = ("m5", "gpio", "lgfx", "xteink")
IDENT = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")

SPI = {k: (int, True) for k in ("sck", "mosi", "miso", "cs", "dc", "rst", "hz")} | {"host": (int, False)}
# 8-bit parallel (i80) panel bus; `data` lists D0..D7. BoardLgfx.cpp drives it on the ESP32-S3 only.
PARALLEL = {k: (int, True) for k in ("wr", "rd", "dc", "cs", "rst", "hz")} | {"data": ("pins", True)}
CALIBRATION = {k: (int, True) for k in ("x_min", "x_max", "y_min", "y_max")}
# Touch controllers: allowed keys per type; all listed keys are required.
TOUCH_TYPES = {
    "xpt2046": {"sck": int, "mosi": int, "miso": int, "cs": int, "irq": int, "calibration": CALIBRATION},
    "cst816s": {"sda": int, "scl": int, "rst": int, "irq": int},
    "m5": {},
}
SCHEMA = {
    "label": (str, True), "chip": (("enum", CHIPS), True), "driver": (("enum", DRIVERS), True),
    "buttons": (int, False), "button_pins": ("pins", False), "touch_pads": ("pins", False),
    "touch_zones": (int, False),
    "m5_board": (str, False), "rotation": (int, False), "battery": (bool, True),
    "installer": (bool, False), "display": ("display", True),
    "led": ({"pin": (int, True), "rgb": (bool, False), "active_low": (bool, False)}, False),
    "panel": ({"type": (str, True), "invert": (bool, False), "bgr": (bool, False),
               "rotation": (int, False), "width": (int, False), "height": (int, False),
               "offset_x": (int, False), "memory_width": (int, False),
               "busy": (int, False), "spi": (SPI, False), "parallel": (PARALLEL, False),
               "backlight": ({"pin": (int, True), "active_high": (bool, True), "offset": (int, False)}, False),
               "power": ({"pin": (int, True), "active_high": (bool, True)}, False)}, False),
    "touch": ("touch", False),
    "sd": ({"cs": (int, True), "sck": (int, False), "miso": (int, False), "mosi": (int, False),
            "shared_spi": (bool, False)}, False),
}
DISPLAY = {"width": (int, True), "height": (int, True), "round": (bool, False), "mono": (bool, False)}
# Keys each driver needs, beyond the always-required ones.
DRIVER_NEEDS = {"lgfx": ("panel", "display"), "m5": ("buttons", "m5_board"),
                "gpio": ("button_pins",), "xteink": ("panel", "buttons")}
# What each display driver's C++ reads: panel types it implements and nested keys it needs.
PANEL_TYPES = {"lgfx": ("ili9341", "st7789"), "xteink": ("ssd1677",)}
PANEL_NEEDS = {"lgfx": ("width", "height", "backlight"), "xteink": ("busy", "spi")}
LGFX_PANEL_KEYS = ("parallel", "offset_x", "memory_width")  # read by BoardLgfx.cpp only
# ESP32 GPIOs wired to a capacitive touch channel (T0, T2..T9); BoardLgfx.cpp reads them with touchRead().
TOUCH_PAD_GPIOS = (0, 2, 4, 12, 13, 14, 15, 27, 32, 33)
TOUCH_PAD_DRIVERS = ("lgfx",)
XTEINK_BUTTONS = 7  # BoardXteink.cpp decodes exactly these: two ADC ladders plus the power key


def _check_panel(board, path):
    driver, panel = board["driver"], board.get("panel")
    if driver not in PANEL_TYPES:
        return
    if panel["type"] not in PANEL_TYPES[driver]:
        raise ConfigError(f"{path}.panel.type", f"driver {driver} supports {list(PANEL_TYPES[driver])}")
    for dotted in PANEL_NEEDS[driver]:
        node = panel
        for key in dotted.split("."):
            if key not in node:
                raise ConfigError(f"{path}.panel.{dotted}", f"required by driver {driver}")
            node = node[key]
    if driver == "lgfx":
        _check_lgfx_bus(board, panel, f"{path}.panel")
    else:
        for key in LGFX_PANEL_KEYS:
            if key in panel:
                raise ConfigError(f"{path}.panel.{key}", f"not supported by driver {driver}")
    if driver == "xteink" and board["buttons"] != XTEINK_BUTTONS:
        raise ConfigError(f"{path}.buttons", f"driver xteink has {XTEINK_BUTTONS} buttons")


def _check_lgfx_bus(board, panel, path):
    if ("spi" in panel) == ("parallel" in panel):
        raise ConfigError(path, "needs exactly one of spi or parallel")
    if "spi" in panel:
        if panel["spi"].get("host") not in (2, 3):
            raise ConfigError(f"{path}.spi.host", "must be 2 or 3")
    else:
        if board["chip"] != "ESP32-S3":
            raise ConfigError(f"{path}.parallel", "needs chip ESP32-S3")
        data = panel["parallel"]["data"]
        if len(data) != 8 or len(set(data)) != 8:
            raise ConfigError(f"{path}.parallel.data", "must list 8 different pins, D0 to D7")
    if panel["backlight"].get("offset", 0) not in range(256):
        raise ConfigError(f"{path}.backlight.offset", "must be 0 to 255")
    # The controller's memory can be wider than the glass; the visible window must fit in it.
    offset = panel.get("offset_x", 0)
    if offset < 0:
        raise ConfigError(f"{path}.offset_x", "must not be negative")
    if panel.get("memory_width", panel["width"]) < panel["width"] + offset:
        raise ConfigError(f"{path}.memory_width", "must be at least width + offset_x")


def _check_touch_pads(board, path):
    pads = board.get("touch_pads")
    if pads is None:
        return
    where = f"{path}.touch_pads"
    if board["chip"] != "ESP32" or board["driver"] not in TOUCH_PAD_DRIVERS:
        raise ConfigError(where, f"needs chip ESP32 and driver {list(TOUCH_PAD_DRIVERS)}")
    for index, pin in enumerate(pads):
        if pin not in TOUCH_PAD_GPIOS:
            raise ConfigError(f"{where}[{index}]", f"GPIO {pin} has no touch channel; use one of {list(TOUCH_PAD_GPIOS)}")
    if len(set(pads)) != len(pads):
        raise ConfigError(where, "pins must be unique")


def _kind_ok(value, kind):
    if kind is int:
        return type(value) is int
    if kind is bool:
        return type(value) is bool
    if kind is str:
        return isinstance(value, str) and bool(value)
    if kind == "pins":
        return isinstance(value, list) and all(type(p) is int for p in value)
    return kind[0] == "enum" and value in kind[1]


def _describe(kind):
    if isinstance(kind, tuple):
        return f"one of {list(kind[1])}"
    return {int: "an integer", bool: "true or false", str: "a non-empty string",
            "pins": "a list of integers"}[kind]


def check_map(value, schema, path):
    """Validate `value` against `schema`; returns it."""
    if not isinstance(value, dict):
        raise ConfigError(path, "must be a mapping")
    for key in value:
        if key not in schema:
            raise ConfigError(f"{path}.{key}", "unknown field")
    for key, (kind, required) in schema.items():
        sub = f"{path}.{key}"
        if key not in value:
            if required:
                raise ConfigError(sub, "missing required field")
            continue
        if isinstance(kind, dict):
            check_map(value[key], kind, sub)
        elif kind == "display":
            check_display(value[key], sub)
        elif kind == "touch":
            check_touch(value[key], sub)
        elif not _kind_ok(value[key], kind):
            raise ConfigError(sub, f"must be {_describe(kind)}")
    return value


def check_display(value, path):
    if value is False:
        return
    if not isinstance(value, dict):
        raise ConfigError(path, "must be false or a map with width and height")
    check_map(value, DISPLAY, path)


def check_touch(value, path):
    kind = value.get("type") if isinstance(value, dict) else None
    if kind not in TOUCH_TYPES:
        raise ConfigError(f"{path}.type", f"must be one of {sorted(TOUCH_TYPES)}")
    schema = {"type": (str, True)}
    for key, sub in TOUCH_TYPES[kind].items():
        schema[key] = (sub if isinstance(sub, dict) else int, True)
    check_map(value, schema, path)


def validate_board(board_id, board):
    """Raise ConfigError (path boards.<id>.<key>) unless the row is valid; returns it."""
    path = f"boards.{board_id}"
    check_map(board, SCHEMA, path)
    if "m5_board" in board and not IDENT.fullmatch(board["m5_board"]):
        raise ConfigError(f"{path}.m5_board", "must be a C identifier such as board_M5StickS3")
    for key in DRIVER_NEEDS[board["driver"]]:
        if key not in board:
            raise ConfigError(f"{path}.{key}", f"required by driver {board['driver']}")
    if board["driver"] in ("lgfx", "xteink") and not board["display"]:
        raise ConfigError(f"{path}.display", f"driver {board['driver']} needs a display")
    _check_panel(board, path)
    for where, value in ((f"{path}.rotation", board.get("rotation", 0)),
                         (f"{path}.panel.rotation", (board.get("panel") or {}).get("rotation", 0))):
        if value not in range(4):
            raise ConfigError(where, "must be 0, 1, 2 or 3")
    _check_touch_pads(board, path)
    if board.get("touch_zones", 0) < 0:
        raise ConfigError(f"{path}.touch_zones", "must not be negative")
    if board.get("touch_zones", 0) > 0:
        if "touch" not in board:
            raise ConfigError(f"{path}.touch", "required when touch_zones > 0")
        if not board["display"]:
            raise ConfigError(f"{path}.display", "touch_zones needs a display")
    return board
