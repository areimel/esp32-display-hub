import copy
import unittest

from support import make_ctx, default_config
from config.core import ConfigError
from generate_config import render


class SectionTests(unittest.TestCase):
    def setUp(self):
        self.data = default_config()

    def rejected(self, section, key, value, fragment=None):
        data = copy.deepcopy(self.data)
        data[section][key] = value
        with self.assertRaises(ConfigError) as caught:
            render(data, make_ctx())
        self.assertIn(f"{section}.{key}", str(caught.exception))
        if fragment:
            self.assertIn(fragment, str(caught.exception))

    def test_default_renders(self):
        header, features = render(self.data, make_ctx())
        self.assertIn("#pragma once", header)
        self.assertIn("namespace AppConfig {", header)
        self.assertIn('PROJECT_NAME = "Display Hub"', header)
        self.assertIn("DISPLAY_BRIGHTNESS = 64;", header)
        self.assertIn('WIFI_HOSTNAME = "display-hub"', header)
        self.assertIn('DEV_WIFI_SSID = ""', header)
        self.assertEqual(features["FEATURE_DISPLAY"], True)
        self.assertEqual(features["FEATURE_OTA"], False)  # no secrets

    def test_optional_sections_default(self):
        for key in ("wifi", "ota", "display", "gestures"):
            del self.data[key]
        header, features = render(self.data, make_ctx())
        self.assertIn("LONG_PRESS_MS = 650;", header)
        self.assertIn("#include <stdint.h>", header)
        self.assertEqual(features["FEATURE_WIFI"], False)

    def test_bounds(self):
        self.rejected("project", "name", "")
        self.rejected("project", "name", "x" * 33)
        self.rejected("wifi", "hostname", "-bad")
        self.rejected("wifi", "hostname", "a" * 33)
        self.rejected("wifi", "hostname", "has_underscore")
        self.rejected("display", "brightness", 0)
        self.rejected("display", "brightness", 256)
        self.rejected("gestures", "debounce_ms", 0)
        self.rejected("gestures", "double_click_ms", 49)
        self.rejected("gestures", "long_press_ms", 99)

    def test_feature_sd_truth_table(self):
        for board_id in ("sticks3", "cyd2usb", "x4"):
            for enabled in (False, True):
                data = copy.deepcopy(self.data)
                data["sd"] = {"enabled": enabled}
                _, features = render(data, make_ctx(board_id))
                self.assertEqual(features["FEATURE_SD"], enabled and board_id != "sticks3", (board_id, enabled))
        del self.data["sd"]
        self.assertFalse(render(self.data, make_ctx("cyd2usb"))[1]["FEATURE_SD"])

    def test_hub_needs_wifi_and_a_display(self):
        header, features = render(self.data, make_ctx("nerdstick"))
        self.assertTrue(features["FEATURE_HUB"])
        self.assertIn("HUB_PORT = 7780;", header)
        self.rejected("hub", "port", 0)
        self.rejected("hub", "port", 65536)
        self.data["wifi"]["enabled"] = False
        self.assertFalse(render(self.data, make_ctx("nerdstick"))[1]["FEATURE_HUB"])
        self.data["wifi"]["enabled"] = True
        ctx = make_ctx("nerdstick")
        ctx.board = {**ctx.board, "display": False}
        self.assertFalse(render(self.data, ctx)[1]["FEATURE_HUB"])
        del self.data["hub"]
        self.assertFalse(render(self.data, make_ctx("nerdstick"))[1]["FEATURE_HUB"])

    def test_sd_rejects_unknown_key(self):
        self.rejected("sd", "speed", 1)

    def test_display_feature_on_mono_and_round_boards(self):
        for board_id in ("x4", "stopwatch", "cyd"):
            self.assertTrue(render(self.data, make_ctx(board_id))[1]["FEATURE_DISPLAY"], board_id)

    def test_gesture_ordering_message_unchanged(self):
        self.data["gestures"] = {"debounce_ms": 100, "double_click_ms": 80, "long_press_ms": 650}
        with self.assertRaises(ConfigError) as caught:
            render(self.data, make_ctx())
        self.assertIn("Gesture timing must satisfy debounce_ms < double_click_ms < long_press_ms",
                      str(caught.exception))

    def test_display_feature_needs_board_display(self):
        ctx = make_ctx("cyd")
        ctx.board = {**ctx.board, "display": False}
        _, features = render(self.data, ctx)
        self.assertFalse(features["FEATURE_DISPLAY"])

    def test_disabled_features(self):
        self.data["wifi"]["enabled"] = False
        _, features = render(self.data, make_ctx(secrets={"ota_password": "pw"}))
        self.assertFalse(features["FEATURE_WIFI"])
        self.assertFalse(features["FEATURE_OTA"])  # OTA needs WiFi

    def test_ota_with_password(self):
        ctx = make_ctx(secrets={"ota_password": 'p"w'})
        header, features = render(self.data, ctx)
        self.assertTrue(features["FEATURE_OTA"])
        self.assertIn("#if FEATURE_OTA", header)
        self.assertIn('OTA_PASSWORD = "p\\"w"', header)

    def test_ota_without_password(self):
        ctx = make_ctx(secrets={})
        header, features = render(self.data, ctx)
        self.assertFalse(features["FEATURE_OTA"])
        self.assertNotIn("OTA_PASSWORD", header)
        self.assertIn("OTA disabled: no ota_password in secrets.yaml", ctx.warnings)

    def test_ota_forced_off_without_wifi_emits_no_password(self):
        self.data["wifi"]["enabled"] = False
        ctx = make_ctx(secrets={"ota_password": "pw"})
        header, features = render(self.data, ctx)
        self.assertFalse(features["FEATURE_OTA"])
        self.assertNotIn("OTA_PASSWORD", header)
        self.assertIn("OTA disabled: wifi.enabled is false", ctx.warnings)

    def test_dev_wifi_from_secrets(self):
        header, _ = render(self.data, make_ctx(secrets={"wifi_ssid": "net", "wifi_password": "pw"}))
        self.assertIn('DEV_WIFI_SSID = "net"', header)
        self.assertIn('DEV_WIFI_PASSWORD = "pw"', header)


if __name__ == "__main__":
    unittest.main()
