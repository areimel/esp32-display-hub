import tempfile
import unittest
from pathlib import Path

import support  # noqa: F401  (puts scripts/ on sys.path)
import sim  # noqa: E402


class ModelScreenTests(unittest.TestCase):
    def test_defaults_and_flags(self):
        self.assertEqual(sim.model_screen({"screen": {"pixels": [240, 135]}}), (240, 135, False, False))
        self.assertEqual(sim.model_screen({"screen": {"pixels": [466, 466], "round": True}}), (466, 466, True, False))
        self.assertEqual(sim.model_screen({"screen": {"pixels": [800, 480], "mono": True}}), (800, 480, False, True))

    def test_missing_screen(self):
        self.assertIsNone(sim.model_screen({"name": "x"}))
        self.assertIsNone(sim.model_screen(None))

    def test_invalid_pixels(self):
        for pixels in (None, [240], [240, 135, 1], [0, 135], [-1, 5], [240.5, 135], ["240", 135],
                       [True, 135], [sim.MAX_PIXELS + 1, 10], "240x135"):
            with self.subTest(pixels=pixels), self.assertRaises(ValueError):
                sim.model_screen({"screen": {"pixels": pixels}})

    def test_invalid_flags_and_keys(self):
        for screen in ({"pixels": [10, 10], "round": "yes"}, {"pixels": [10, 10], "mono": 1},
                       {"pixels": [10, 20], "round": True}, {"pixels": [10, 10], "colour": True}, [10, 10]):
            with self.subTest(screen=screen), self.assertRaises(ValueError):
                sim.model_screen({"screen": screen})


class DiscoverModelsTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def model(self, model_id, text):
        (self.root / model_id).mkdir()
        (self.root / model_id / "model.yaml").write_text(text, encoding="utf-8")

    def test_discovery_skips_boards_and_missing_screen(self):
        self.model("cardputer", "name: Cardputer\nscreen: {pixels: [240, 135]}\n")
        self.model("papermono", "screen: {pixels: [400, 300], mono: true}\n")
        self.model("stackchan", "name: no screen here\n")
        self.model("sticks3", "screen: {pixels: [10, 10]}\n")
        (self.root / "empty-dir").mkdir()  # no model.yaml: ignored
        found, notes, errors = sim.discover_models(self.root, {"sticks3": {}})
        self.assertEqual(found, {"cardputer": (240, 135, False, False), "papermono": (400, 300, False, True)})
        self.assertEqual(errors, [])
        self.assertEqual(len(notes), 2)
        self.assertTrue(any(n.startswith("sticks3:") and "board" in n for n in notes))
        self.assertTrue(any(n.startswith("stackchan:") and "no screen" in n for n in notes))

    def test_only_restricts_and_reports_unknown(self):
        self.model("a", "screen: {pixels: [8, 8]}\n")
        self.model("b", "screen: {pixels: [9, 9]}\n")
        found, notes, errors = sim.discover_models(self.root, {}, ["b", "nope"])
        self.assertEqual(list(found), ["b"])
        self.assertEqual(notes, [])
        self.assertEqual(len(errors), 1)
        self.assertIn("nope", errors[0])

    def test_invalid_files_are_errors(self):
        self.model("bad-pixels", "screen: {pixels: [0, 5]}\n")
        self.model("bad-yaml", "screen: [unclosed\n")
        found, notes, errors = sim.discover_models(self.root, {})
        self.assertEqual(found, {})
        self.assertEqual(sorted(e.split(":")[0] for e in errors), ["bad-pixels", "bad-yaml"])

    def test_missing_models_dir(self):
        self.assertEqual(sim.discover_models(self.root / "absent", {}), ({}, [], []))


if __name__ == "__main__":
    unittest.main()
