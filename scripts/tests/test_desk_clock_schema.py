"""The desk clock's `clock` and `weather` sections and its generated header."""
import copy
import tempfile
import unittest
from pathlib import Path

from support import ROOT, make_ctx
from config.core import ConfigError, UniqueKeyLoader, load_secrets, load_yaml, load_sections
from generate_config import generate, render

EXAMPLE = ROOT / "examples/desk-clock"
LAT, LON = "40.7128", "-74.0060"


def example():
    return load_yaml(EXAMPLE / "config.yaml")


def header(data=None, secrets=None, board="cyd"):
    ctx = make_ctx(board, secrets)
    return render(data or example(), ctx, EXAMPLE)[0], ctx


class DeskClockSchemaTests(unittest.TestCase):
    def reject(self, section, key, value, secrets=None, fragment=None):
        data = example()
        data[section][key] = value
        with self.assertRaises(ConfigError) as caught:
            header(data, secrets)
        self.assertIn(f"{section}.{key}", str(caught.exception))
        return str(caught.exception)

    def test_example_without_secrets(self):
        text, ctx = header()
        for line in ('CLOCK_TZ = "EST5EDT,M3.2.0,M11.1.0";', "bool CLOCK_24H = false;",
                     'CLOCK_NTP = "pool.ntp.org";', "bool WEATHER_ENABLED = true;",
                     "bool WEATHER_METRIC = false;", "uint32_t WEATHER_REFRESH_MIN = 15;",
                     "bool WEATHER_HAS_LOCATION = false;", 'WEATHER_LAT = "";', 'WEATHER_LON = "";'):
            self.assertIn(line, text)
        self.assertTrue(any("weather has no location" in w for w in ctx.warnings))

    def test_example_with_secrets(self):
        text, ctx = header(secrets={"weather_lat": LAT, "weather_lon": LON})
        self.assertIn("WEATHER_HAS_LOCATION = true;", text)
        self.assertIn('WEATHER_LAT = "40.7128";', text)
        self.assertIn('WEATHER_LON = "-74.006";', text)
        self.assertFalse(any("weather has no location" in w for w in ctx.warnings))

    def test_disabled_weather_no_warning(self):
        data = example()
        data["weather"]["enabled"] = False
        self.assertFalse(header(data)[1].warnings and any("location" in w for w in header(data)[1].warnings))

    def test_generate_entry_point_and_secrets_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            secrets = Path(tmp) / "secrets.yaml"
            secrets.write_text(f'weather_lat: "{LAT}"\nweather_lon: "{LON}"\n')
            ctx = make_ctx("cyd", load_secrets(secrets))
            out = Path(tmp) / "generated_config.h"
            generate(EXAMPLE / "config.yaml", out, ctx)
            self.assertIn("WEATHER_HAS_LOCATION = true;", out.read_text())

    def test_sections_registered(self):
        keys = [m.KEY for m in load_sections(example(), EXAMPLE)]
        self.assertEqual(keys[-2:], ["clock", "weather"])

    def test_24h_and_metric(self):
        data = example()
        data["clock"]["format"] = 24
        data["weather"]["units"] = "metric"
        text, _ = header(data)
        self.assertIn("CLOCK_24H = true;", text)
        self.assertIn("WEATHER_METRIC = true;", text)

    def test_bad_clock(self):
        for tz in ("", "ab", "5EST", "EST 5EDT", "EST5\u00e9", 5, "E" * 65):
            self.reject("clock", "timezone", tz)

    def test_bad_format_and_ntp(self):
        for fmt in (0, 13, "12", True, 12.0):
            self.reject("clock", "format", fmt)
        for ntp in ("", "bad host", "-x.org", "a" * 65, 5):
            self.reject("clock", "ntp", ntp)

    def test_bad_weather(self):
        for units in ("kelvin", "", None):
            self.reject("weather", "units", units)
        for minutes in (9, 181, "15", True):
            self.reject("weather", "refresh_min", minutes)
        self.reject("weather", "enabled", "yes")

    def test_valid_posix_forms(self):
        for tz in ("UTC0", "<+03>-3", "CET-1CEST,M3.5.0,M10.5.0/3"):
            data = example()
            data["clock"]["timezone"] = tz
            self.assertIn(tz, header(data)[0])

    def test_one_coordinate_alone(self):
        for secrets in ({"weather_lat": LAT}, {"weather_lon": LON}):
            with self.assertRaises(ConfigError) as caught:
                header(secrets=secrets)
            message = str(caught.exception)
            self.assertIn("weather_lat", message)
            self.assertIn("weather_lon", message)
            self.assertIn("secrets.yaml", message)
            self.assertNotIn("40.71", message)
            self.assertNotIn("74.00", message)

    def test_out_of_range_and_malformed_never_echo(self):
        cases = [("weather_lat", "91.5123"), ("weather_lat", "-90.0001"), ("weather_lon", "180.5551"),
                 ("weather_lon", "-181"), ("weather_lat", "north"), ("weather_lat", "1e2"),
                 ("weather_lat", ""), ("weather_lon", "12,5")]
        for key, bad in cases:
            other = "weather_lon" if key == "weather_lat" else "weather_lat"
            secrets = {key: bad, other: "10"}
            with self.assertRaises(ConfigError) as caught:
                header(secrets=secrets)
            message = str(caught.exception)
            self.assertIn(f"secrets.yaml.{key}", message)
            if bad:
                self.assertNotIn(bad, message)

    def test_boundaries_and_normalization(self):
        text, _ = header(secrets={"weather_lat": "90", "weather_lon": "-180.00000"})
        self.assertIn('WEATHER_LAT = "90";', text)
        self.assertIn('WEATHER_LON = "-180";', text)
        text, _ = header(secrets={"weather_lat": "-0.00001", "weather_lon": "+12.34567"})
        self.assertIn('WEATHER_LAT = "0";', text)
        self.assertIn('WEATHER_LON = "12.3457";', text)

    def test_unknown_fields_rejected(self):
        data = example()
        data["weather"]["lat"] = 1.0  # coordinates must never live in config.yaml
        with self.assertRaises(ConfigError) as caught:
            header(data)
        self.assertIn("weather.lat", str(caught.exception))

    def test_secrets_keys_accepted_and_numbers_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "secrets.yaml"
            path.write_text("weather_lat: 40.7\n")
            with self.assertRaises(ConfigError) as caught:
                load_secrets(path)
            self.assertIn("secrets.yaml.weather_lat", str(caught.exception))
            self.assertNotIn("40.7", str(caught.exception))


if __name__ == "__main__":
    unittest.main()
