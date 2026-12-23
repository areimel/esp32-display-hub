import copy
import unittest

from support import BOARDS, default_config, make_ctx
from config.board_schema import validate_board
from config.boards import board_defines, hold_buttons, select_board, unused_libs
from config.core import ConfigError
from config.sections.buttons import button_count, physical_buttons
from generate_config import render


def cyd2usb():
    return copy.deepcopy(BOARDS["cyd2usb"])


class BoardValidationTests(unittest.TestCase):
    def rejected(self, board, path, board_id="cyd2usb"):
        with self.assertRaises(ConfigError) as caught:
            select_board({board_id: board}, board_id)
        self.assertIn(f"boards.{board_id}.{path}", str(caught.exception))

    def test_every_real_row_validates(self):
        for board_id, board in BOARDS.items():
            with self.subTest(board=board_id):
                validate_board(board_id, board)

    def test_required_boards_exist(self):
        for board_id in ("cyd", "cyd2usb", "cydusbc", "jc2432w328", "nerdstick", "nmtv", "stopwatch", "x4"):
            self.assertIn(board_id, BOARDS)
        self.assertIs(BOARDS["x4"]["installer"], False)
        self.assertIs(BOARDS["nerdstick"]["installer"], True)  # screen and buttons confirmed 2026-12-23
        self.assertIs(BOARDS["nmtv"]["installer"], True)  # screen and touch seen working 2026-12-21

    def test_unknown_keys(self):
        board = cyd2usb()
        board["extra"] = 1
        self.rejected(board, "extra")
        board = cyd2usb()
        board["panel"]["spi"]["clock"] = 1
        self.rejected(board, "panel.spi.clock")
        board = cyd2usb()
        board["touch"]["calibration"]["z"] = 1
        self.rejected(board, "touch.calibration.z")

    def test_missing_nested_key(self):
        board = cyd2usb()
        del board["panel"]["spi"]["sck"]
        self.rejected(board, "panel.spi.sck")
        board = cyd2usb()
        del board["touch"]["irq"]
        self.rejected(board, "touch.irq")

    def test_bad_enums_and_types(self):
        for key, value in (("driver", "spi"), ("chip", "ESP8266"), ("battery", "yes"), ("rotation", "1")):
            board = cyd2usb()
            board[key] = value
            self.rejected(board, key)
        board = cyd2usb()
        board["touch"]["type"] = "gt911"
        self.rejected(board, "touch.type")

    def test_display_true_rejected(self):
        board = cyd2usb()
        board["display"] = True
        self.rejected(board, "display")
        board["display"] = {"width": 320}
        self.rejected(board, "display.height")

    def test_touch_zones_need_touch_and_display(self):
        board = cyd2usb()
        del board["touch"]
        self.rejected(board, "touch")
        board = copy.deepcopy(BOARDS["esp32"])
        board["touch_zones"] = 2
        self.rejected(board, "touch", "esp32")

    def test_driver_requirements(self):
        for board_id, key in (("sticks3", "m5_board"), ("esp32", "button_pins"), ("x4", "panel"),
                              ("cyd", "panel")):
            board = copy.deepcopy(BOARDS[board_id])
            del board[key]
            self.rejected(board, key, board_id)
        board = copy.deepcopy(BOARDS["sticks3"])
        board["m5_board"] = "bad name"
        self.rejected(board, "m5_board", "sticks3")


class TouchPadSchemaTests(unittest.TestCase):
    def nmtv(self, edit=lambda r: None):
        row = copy.deepcopy(BOARDS["nmtv"])
        edit(row)
        return row

    def bad(self, edit, path):
        with self.assertRaises(ConfigError) as caught:
            validate_board("nmtv", self.nmtv(edit))
        self.assertIn(path, str(caught.exception))

    def test_valid_pads(self):
        validate_board("nmtv", self.nmtv(lambda r: r.update(touch_pads=[32, 33, 4])))
        validate_board("nmtv", self.nmtv(lambda r: r.update(touch_pads=[])))

    def test_pad_pins_must_be_touch_capable(self):
        self.bad(lambda r: r.update(touch_pads=[34]), "boards.nmtv.touch_pads[0]")
        self.bad(lambda r: r.update(touch_pads=[32, 5]), "boards.nmtv.touch_pads[1]")
        self.bad(lambda r: r.update(touch_pads=[32, 32]), "boards.nmtv.touch_pads")
        self.bad(lambda r: r.update(touch_pads=["32"]), "boards.nmtv.touch_pads")

    def test_pads_need_esp32_and_lgfx(self):
        self.bad(lambda r: r.update(chip="ESP32-S3"), "boards.nmtv.touch_pads")
        row = copy.deepcopy(BOARDS["esp32"])
        row["touch_pads"] = [32]
        with self.assertRaises(ConfigError) as caught:
            validate_board("esp32", row)
        self.assertIn("boards.esp32.touch_pads", str(caught.exception))

    def test_panel_power_keys(self):
        self.bad(lambda r: r["panel"]["power"].pop("pin"), "boards.nmtv.panel.power.pin")
        self.bad(lambda r: r["panel"]["power"].pop("active_high"), "boards.nmtv.panel.power.active_high")
        self.bad(lambda r: r["panel"]["power"].update(extra=1), "boards.nmtv.panel.power.extra")
        validate_board("nmtv", self.nmtv(lambda r: r["panel"].pop("power")))


class DriverSchemaTests(unittest.TestCase):
    def bad(self, board_id, edit, path):
        row = copy.deepcopy(BOARDS[board_id])
        edit(row)
        with self.assertRaises(ConfigError) as caught:
            validate_board(board_id, row)
        self.assertIn(path, str(caught.exception))

    def test_panel_type_must_match_driver(self):
        self.bad("cyd", lambda r: r["panel"].update(type="ili9488"), "boards.cyd.panel.type")
        self.bad("x4", lambda r: r["panel"].update(type="st7789"), "boards.x4.panel.type")

    def test_keys_the_drivers_read_are_required(self):
        self.bad("cyd2usb", lambda r: r["panel"].pop("backlight"), "boards.cyd2usb.panel.backlight")
        self.bad("cyd2usb", lambda r: r["panel"]["spi"].pop("host"), "boards.cyd2usb.panel.spi.host")
        self.bad("cyd2usb", lambda r: r["panel"]["spi"].update(host=1), "boards.cyd2usb.panel.spi.host")
        self.bad("x4", lambda r: r["panel"].pop("busy"), "boards.x4.panel.busy")
        self.bad("x4", lambda r: r.update(buttons=6), "boards.x4.buttons")

    def test_panel_needs_exactly_one_bus(self):
        self.bad("nerdstick", lambda r: r["panel"].pop("parallel"), "boards.nerdstick.panel")
        spi = BOARDS["nmtv"]["panel"]["spi"]
        self.bad("nerdstick", lambda r: r["panel"].update(spi=spi), "boards.nerdstick.panel")
        self.bad("x4", lambda r: r["panel"].pop("spi"), "boards.x4.panel.spi")

    def test_parallel_bus(self):
        where = "boards.nerdstick.panel.parallel"
        bus = lambda **kw: lambda r: r["panel"]["parallel"].update(kw)
        self.bad("nerdstick", bus(data=[39, 40, 41, 42, 45, 46, 47]), f"{where}.data")
        self.bad("nerdstick", bus(data=[39, 39, 41, 42, 45, 46, 47, 48]), f"{where}.data")
        self.bad("nerdstick", bus(clk=1), f"{where}.clk")
        self.bad("nerdstick", lambda r: r["panel"]["parallel"].pop("wr"), f"{where}.wr")
        self.bad("nerdstick", lambda r: r.update(chip="ESP32"), where)
        parallel = BOARDS["nerdstick"]["panel"]["parallel"]
        self.bad("x4", lambda r: r["panel"].update(parallel=parallel), "boards.x4.panel.parallel")
        self.bad("x4", lambda r: r["panel"].update(offset_x=1), "boards.x4.panel.offset_x")

    def test_backlight_offset_range(self):
        for offset in (-1, 256):
            self.bad("nerdstick", lambda r: r["panel"]["backlight"].update(offset=offset),
                     "boards.nerdstick.panel.backlight.offset")

    def test_panel_window_fits_controller_memory(self):
        self.bad("nerdstick", lambda r: r["panel"].update(memory_width=200), "boards.nerdstick.panel.memory_width")
        self.bad("nerdstick", lambda r: r["panel"].update(offset_x=-1), "boards.nerdstick.panel.offset_x")
        # An offset without memory_width would not fit the panel's own width.
        self.bad("nerdstick", lambda r: r["panel"].pop("memory_width"), "boards.nerdstick.panel.memory_width")

    def test_rotation_range(self):
        self.bad("sticks3", lambda r: r.update(rotation=4), "boards.sticks3.rotation")
        self.bad("cyd", lambda r: r["panel"].update(rotation=-1), "boards.cyd.panel.rotation")

    def test_hold_buttons(self):
        self.assertEqual([hold_buttons(BOARDS[b]) for b in ("sticks3", "esp32", "cyd2usb", "x4", "stopwatch")],
                         [2, 1, 1, 1, 2])


class UnusedLibsTests(unittest.TestCase):
    def test_optional_libs_are_dropped_unless_used(self):
        self.assertEqual(unused_libs(BOARDS["esp32c3"], {}), ["storage", "epd"])
        self.assertEqual(unused_libs(BOARDS["cyd2usb"], {"FEATURE_SD": True}), ["epd"])
        self.assertEqual(unused_libs(BOARDS["x4"], {"FEATURE_SD": False}), ["storage"])
        self.assertEqual(unused_libs(BOARDS["x4"], {"FEATURE_SD": True}), [])


class BoardDefinesTests(unittest.TestCase):
    def defines(self, board_id, features=None):
        return dict(board_defines(board_id, BOARDS[board_id], features or {}, "1.0")[1])

    def test_button_count_includes_zones(self):
        self.assertEqual(button_count(BOARDS["cyd2usb"]), 2)
        self.assertEqual(physical_buttons(BOARDS["cyd2usb"]), 0)
        self.assertEqual(button_count(BOARDS["sticks3"]), 2)
        self.assertEqual(button_count(BOARDS["x4"]), 7)
        self.assertEqual(button_count(BOARDS["esp32"]), 1)
        self.assertEqual(button_count({"button_pins": [0], "touch_zones": 2}), 3)

    def test_cyd2usb_macros(self):
        d = self.defines("cyd2usb")
        expected = {
            "BOARD_DRIVER_LGFX": 1, "BOARD_BUTTON_COUNT": 2, "BOARD_PHYSICAL_BUTTONS": 0,
            "BOARD_TOUCH_ZONES": 2, "BOARD_HOLD_BUTTONS": 1, "BOARD_HAS_TOUCH": 1, "BOARD_LED_PIN": 4, "BOARD_LED_RGB": 0,
            "BOARD_LED_ACTIVE_LOW": 1, "BOARD_HAS_DISPLAY": 1, "BOARD_DISPLAY_W": 320,
            "BOARD_DISPLAY_H": 240, "BOARD_DISPLAY_ROUND": 0, "BOARD_DISPLAY_MONO": 0,
            "BOARD_HAS_BATTERY": 0, "BOARD_HAS_SD": 1, "BOARD_ROTATION": 1,
            "BOARD_PANEL_TYPE_ST7789": 1, "BOARD_PANEL_INVERT": 1, "BOARD_PANEL_BGR": 1,
            "BOARD_PANEL_ROTATION": 0, "BOARD_PANEL_WIDTH": 240, "BOARD_PANEL_HEIGHT": 320,
            "BOARD_PANEL_SPI_HOST": 2, "BOARD_PANEL_SPI_SCK": 14, "BOARD_PANEL_SPI_MOSI": 13,
            "BOARD_PANEL_SPI_MISO": 12, "BOARD_PANEL_SPI_CS": 15, "BOARD_PANEL_SPI_DC": 2,
            "BOARD_PANEL_SPI_RST": -1, "BOARD_PANEL_SPI_HZ": 40000000,
            "BOARD_PANEL_BACKLIGHT_PIN": 21, "BOARD_PANEL_BACKLIGHT_ACTIVE_HIGH": 1,
            "BOARD_TOUCH_TYPE_XPT2046": 1, "BOARD_TOUCH_SCK": 25, "BOARD_TOUCH_MOSI": 32,
            "BOARD_TOUCH_MISO": 39, "BOARD_TOUCH_CS": 33, "BOARD_TOUCH_IRQ": 36,
            "BOARD_TOUCH_CALIBRATION_X_MIN": 300, "BOARD_TOUCH_CALIBRATION_X_MAX": 3900,
            "BOARD_TOUCH_CALIBRATION_Y_MIN": 3900, "BOARD_TOUCH_CALIBRATION_Y_MAX": 300,
            "BOARD_SD_CS": 5, "BOARD_SD_SCK": 18, "BOARD_SD_MISO": 19, "BOARD_SD_MOSI": 23,
            "BOARD_TOUCH_PADS": 0, "BOARD_PANEL_POWER_PIN": -1, "BOARD_PANEL_POWER_ACTIVE_HIGH": 0,
        }
        self.assertEqual(d, expected)
        self.assertNotIn("BOARD_BUTTON_PINS", d)
        self.assertNotIn("BOARD_M5_BOARD", d)

    def test_nmtv_macros(self):
        d = self.defines("nmtv")
        self.assertEqual((d["BOARD_BUTTON_COUNT"], d["BOARD_PHYSICAL_BUTTONS"], d["BOARD_HOLD_BUTTONS"]), (1, 1, 1))
        self.assertEqual((d["BOARD_TOUCH_PADS"], d["BOARD_TOUCH_PAD_PINS"]), (1, "{32}"))
        self.assertEqual((d["BOARD_HAS_TOUCH"], d["BOARD_TOUCH_ZONES"]), (0, 0))
        self.assertEqual((d["BOARD_PANEL_POWER_PIN"], d["BOARD_PANEL_POWER_ACTIVE_HIGH"]), (21, 0))
        self.assertEqual((d["BOARD_PANEL_SPI_MISO"], d["BOARD_PANEL_SPI_RST"]), (-1, -1))
        self.assertEqual((d["BOARD_PANEL_BACKLIGHT_PIN"], d["BOARD_PANEL_BACKLIGHT_ACTIVE_HIGH"]), (19, 0))
        self.assertNotIn("BOARD_BUTTON_PINS", d)
        self.assertEqual(button_count({"button_pins": [0], "touch_pads": [32]}), 2)
        self.assertEqual(unused_libs(BOARDS["nmtv"], {}), ["storage", "epd"])

    def test_nerdstick_macros(self):
        d = self.defines("nerdstick")
        self.assertEqual((d["BOARD_BUTTON_PINS"], d["BOARD_HOLD_BUTTONS"]), ("{0,14}", 2))
        self.assertEqual((d["BOARD_DISPLAY_W"], d["BOARD_DISPLAY_H"]), (320, 170))
        self.assertEqual((d["BOARD_PANEL_WIDTH"], d["BOARD_PANEL_HEIGHT"]), (170, 320))
        self.assertEqual((d["BOARD_PANEL_OFFSET_X"], d["BOARD_PANEL_MEMORY_WIDTH"]), (35, 240))
        self.assertEqual(d["BOARD_PANEL_PARALLEL_DATA"], "{39,40,41,42,45,46,47,48}")
        pins = [d[f"BOARD_PANEL_PARALLEL_{k}"] for k in ("WR", "RD", "DC", "CS", "RST")]
        self.assertEqual(pins, [8, 9, 7, 6, 5])
        self.assertEqual((d["BOARD_PANEL_POWER_PIN"], d["BOARD_PANEL_POWER_ACTIVE_HIGH"]), (15, 1))
        self.assertEqual(d["BOARD_PANEL_BACKLIGHT_OFFSET"], 192)
        # Observed on hardware 2026-12-23: colours, inversion and orientation.
        self.assertEqual((d["BOARD_PANEL_BGR"], d["BOARD_PANEL_INVERT"], d["BOARD_ROTATION"]), (1, 1, 1))
        self.assertNotIn("BOARD_PANEL_SPI_HOST", d)

    def test_x4_macros(self):
        d = self.defines("x4")
        self.assertEqual(d["BOARD_DRIVER_XTEINK"], 1)
        self.assertEqual((d["BOARD_DISPLAY_W"], d["BOARD_DISPLAY_H"], d["BOARD_DISPLAY_MONO"]), (800, 480, 1))
        self.assertEqual((d["BOARD_BUTTON_COUNT"], d["BOARD_TOUCH_ZONES"], d["BOARD_HAS_TOUCH"]), (7, 0, 0))
        self.assertEqual((d["BOARD_SD_CS"], d["BOARD_SD_SHARED_SPI"], d["BOARD_PANEL_BUSY"]), (12, 1, 6))
        self.assertEqual(d["BOARD_PANEL_TYPE_SSD1677"], 1)
        self.assertEqual(d["BOARD_LED_PIN"], -1)
        self.assertEqual(d["BOARD_HAS_BATTERY"], 1)

    def test_m5_board_is_bare_token(self):
        d = self.defines("sticks3")
        self.assertEqual(d["BOARD_M5_BOARD"], "board_M5StickS3")
        self.assertEqual((d["BOARD_DISPLAY_W"], d["BOARD_DISPLAY_H"], d["BOARD_ROTATION"]), (240, 135, 1))
        self.assertEqual(self.defines("stopwatch")["BOARD_DISPLAY_ROUND"], 1)
        self.assertEqual(self.defines("stopwatch")["BOARD_TOUCH_TYPE_M5"], 1)

    def test_existing_esp32_macros_unchanged(self):
        strings, plain = board_defines("esp32", BOARDS["esp32"], {"FEATURE_WIFI": True}, "v1")
        self.assertEqual(strings, [("APP_BOARD_ID", "esp32"), ("BOARD_LABEL", "ESP32 DevKit (classic)"),
                                   ("FIRMWARE_VERSION", "v1")])
        self.assertEqual(plain, [
            ("BOARD_DRIVER_GPIO", 1), ("BOARD_BUTTON_COUNT", 1), ("BOARD_PHYSICAL_BUTTONS", 1),
            ("BOARD_TOUCH_ZONES", 0), ("BOARD_HOLD_BUTTONS", 1), ("BOARD_HAS_TOUCH", 0), ("BOARD_BUTTON_PINS", "{0}"),
            ("BOARD_TOUCH_PADS", 0), ("BOARD_PANEL_POWER_PIN", -1), ("BOARD_PANEL_POWER_ACTIVE_HIGH", 0),
            ("BOARD_LED_PIN", 2), ("BOARD_LED_RGB", 0), ("BOARD_LED_ACTIVE_LOW", 0),
            ("BOARD_HAS_DISPLAY", 0), ("BOARD_DISPLAY_W", 0), ("BOARD_DISPLAY_H", 0),
            ("BOARD_DISPLAY_ROUND", 0), ("BOARD_DISPLAY_MONO", 0), ("BOARD_HAS_BATTERY", 0),
            ("BOARD_HAS_SD", 0), ("BOARD_ROTATION", 0), ("FEATURE_WIFI", 1)])

    def test_buttons_config_against_touch_zones(self):
        data = default_config()
        data["buttons"] = data["buttons"] + [copy.deepcopy(data["buttons"][0])]
        ctx = make_ctx("cyd2usb")
        header, _ = render(data, ctx)
        self.assertIn("buttons[2] ignored: board cyd2usb has 2 button(s)", ctx.warnings)
        data["buttons"] = data["buttons"][:1]
        ctx = make_ctx("cyd2usb")
        header, _ = render(data, ctx)
        self.assertEqual(sum(1 for line in header.splitlines() if line.startswith("  { {")), 2)


if __name__ == "__main__":
    unittest.main()
