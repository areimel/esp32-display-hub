"""clock and weather: the desk clock's `schema:` module (exports two sections via SECTIONS).

Coordinates are read from secrets.yaml (weather_lat / weather_lon), never from config.yaml.
Error messages name keys only, never values.
"""
import re
from types import SimpleNamespace

from config.core import ConfigError, boolean, cstr, fields, integer, is_printable

TZ_START = re.compile(r"^(?:[A-Za-z]{3,}|<[^<>\s]+>)")
HOST = re.compile(r"^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$")
DECIMAL = re.compile(r"^[+-]?(?:\d+\.?\d*|\.\d+)$")


def _clock_validate(value, ctx):
    value = fields(value, ["timezone", "format", "ntp"], "clock")
    tz, ntp = value["timezone"], value["ntp"]
    if (not isinstance(tz, str) or not 3 <= len(tz) <= 64 or not is_printable(tz)
            or " " in tz or not TZ_START.match(tz)):
        raise ConfigError("clock.timezone", "must be a POSIX TZ string of 3-64 printable ASCII "
                          "characters without spaces, starting with a 3+ letter or <name> zone, "
                          'e.g. "EST5EDT,M3.2.0,M11.1.0"')
    if type(value["format"]) is not int or value["format"] not in (12, 24):
        raise ConfigError("clock.format", "must be 12 or 24")
    if not isinstance(ntp, str) or not 1 <= len(ntp) <= 64 or not HOST.match(ntp):
        raise ConfigError("clock.ntp", "must be a hostname of 1-64 letters, digits, dots or hyphens")
    return {"timezone": tz, "h24": value["format"] == 24, "ntp": ntp}


def _clock_emit(cfg, ctx):
    return [f"constexpr const char* CLOCK_TZ = {cstr(cfg['timezone'])};",
            f"constexpr bool CLOCK_24H = {str(cfg['h24']).lower()};",
            f"constexpr const char* CLOCK_NTP = {cstr(cfg['ntp'])};"]


def _degrees(ctx, key, limit):
    """Normalized decimal string (at most 4 decimals) or None; errors never echo the value."""
    path = f"secrets.yaml.{key}"
    raw = ctx.secrets.get(key)
    if raw is None:
        return None
    text = raw.strip()
    if not DECIMAL.match(text) or len(text) > 24:
        raise ConfigError(path, "must be decimal degrees such as \"40.7128\"")
    number = float(text)
    if abs(number) > limit:
        raise ConfigError(path, f"must be between -{limit} and {limit} degrees")
    out = f"{number:.4f}".rstrip("0").rstrip(".")
    return "0" if out in ("-0", "") else out


def _weather_validate(value, ctx):
    value = fields(value, [], "weather", ["enabled", "units", "refresh_min"])
    units = value.get("units", "imperial")
    if units not in ("imperial", "metric"):
        raise ConfigError("weather.units", "must be imperial or metric")
    cfg = {"enabled": boolean(value.get("enabled", True), "weather.enabled"),
           "metric": units == "metric",
           "refresh_min": integer(value.get("refresh_min", 15), 10, 180, "weather.refresh_min")}
    lat, lon = _degrees(ctx, "weather_lat", 90), _degrees(ctx, "weather_lon", 180)
    if (lat is None) != (lon is None):
        raise ConfigError("secrets.yaml", "set both weather_lat and weather_lon, or neither")
    cfg["lat"], cfg["lon"] = lat or "", lon or ""
    if cfg["enabled"] and lat is None:
        ctx.warnings.append("weather has no location: set weather_lat and weather_lon in secrets.yaml")
    return cfg


def _weather_emit(cfg, ctx):
    return [f"constexpr bool WEATHER_ENABLED = {str(cfg['enabled']).lower()};",
            f"constexpr bool WEATHER_METRIC = {str(cfg['metric']).lower()};",
            f"constexpr uint32_t WEATHER_REFRESH_MIN = {cfg['refresh_min']};",
            f"constexpr bool WEATHER_HAS_LOCATION = {str(bool(cfg['lat'])).lower()};",
            f"constexpr const char* WEATHER_LAT = {cstr(cfg['lat'])};",
            f"constexpr const char* WEATHER_LON = {cstr(cfg['lon'])};"]


SECTIONS = [
    SimpleNamespace(KEY="clock", REQUIRED=True, DEFAULT=None, INCLUDES=[],
                    validate=_clock_validate, emit=_clock_emit),
    SimpleNamespace(KEY="weather", REQUIRED=False, DEFAULT={}, INCLUDES=["<stdint.h>"],
                    validate=_weather_validate, emit=_weather_emit),
]
