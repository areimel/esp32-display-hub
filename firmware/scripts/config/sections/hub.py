"""hub: the Display Hub WebSocket server; needs wifi and a display."""
from config.core import boolean, fields, integer

KEY, REQUIRED = "hub", False
DEFAULT = {"enabled": False, "port": 7780}


def validate(value, ctx):
    value = fields(value, [], KEY, DEFAULT)
    return {"enabled": boolean(value.get("enabled", False), "hub.enabled"),
            "port": integer(value.get("port", DEFAULT["port"]), 1, 65535, "hub.port")}


def features(cfg, ctx):
    # The render step also requires FEATURE_WIFI and FEATURE_DISPLAY before keeping this on.
    return {"FEATURE_HUB": cfg["enabled"]}


def emit(cfg, ctx):
    return [f"constexpr uint16_t HUB_PORT = {cfg['port']};"]
