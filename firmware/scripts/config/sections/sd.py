"""sd: microSD storage (lib/storage); the feature needs a board with an `sd` entry."""
from config.core import boolean, fields

KEY, REQUIRED = "sd", False
DEFAULT = {"enabled": False}


def validate(value, ctx):
    value = fields(value, [], KEY, ["enabled"])
    return {"enabled": boolean(value.get("enabled", False), "sd.enabled")}


def features(cfg, ctx):
    return {"FEATURE_SD": cfg["enabled"] and bool(ctx.board.get("sd"))}


def emit(cfg, ctx):
    return []
