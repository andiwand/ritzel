import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

from tools import cyclist


def node(parent, name, text="", *, y=0, left=10, right=80, **attrs):
    return ET.SubElement(parent, "node", {
        "resource-id": f"{cyclist.PACKAGE}:id/{name}", "package": cyclist.PACKAGE,
        "text": text, "bounds": f"[{left},{y}][{right},{y + 10}]", **attrs,
    })


class CyclistTest(unittest.TestCase):
    def setUp(self):
        self.root = ET.Element("hierarchy")
        node(self.root, "text_app_version", "5.4.8")
        node(self.root, "text_state", "Connected")
        node(self.root, "button_disconnect", "DISCONNECT")

    def test_versions_stay_on_their_own_card(self):
        node(self.root, "private", "private label")
        for model in sorted(cyclist.MODELS):
            card = node(self.root, "layout_wrapper")
            node(card, "text_unit_name", model)
            node(card, "text_nordic_version", "Bluetooth® LE ver.4.1.0.0")
            node(card, "text_version", "-" if model.startswith("ST") else "ver 4.2.0 - Latest")
        readings = cyclist.firmware(self.root)
        self.assertIsNone(readings["ST-R7170-L"])
        self.assertEqual(readings["RD-R7150"], "4.2.0")
        with tempfile.TemporaryDirectory() as temp:
            stamp = "2027-01-01T10:15:30Z"
            path = cyclist.save(Path(temp), readings, stamp[:10], captured_at=stamp)
            self.assertEqual(json.loads(path.read_text())["capturedAt"], stamp)
            saved = path.read_text()
            self.assertNotIn("private", saved)
            self.assertNotIn("4.1.0.0", saved)
            self.assertEqual(json.loads(saved)["readings"], readings)
        node(card, "text_version", "ver 4.3.0")
        with self.assertRaises(ValueError):
            cyclist.firmware(self.root)

    def test_switches_follow_models_and_require_a_clean_form(self):
        node(self.root, "text_title", "Switch")
        apply = node(self.root, "button_apply", enabled="false")
        cards = node(self.root, "recycler")
        for model, x, y in [("ST-R7170-R", "Rear shift down", "Rear shift up"),
                            ("ST-R7170-L", "Front shift up", "Front shift down")]:
            card = node(cards, "card")
            buttons = node(card, "recycler_switch_button")
            node(buttons, "text_value", x, y=100)
            last = node(buttons, "text_value", y, y=200)
            node(card, "text_switch_title", model)
        self.assertEqual(cyclist.switches(self.root), {
            "Left X": "Front up", "Left Y": "Front down", "Right X": "Rear down", "Right Y": "Rear up",
        })
        for label, expected in [("FRONT SHIFT NEXT", "Front next"), ("RD function", "RD function"),
                                ("D-FLY Ch. 1", "D-FLY 1"), ("D-FLY Ch. 4", "D-FLY 4")]:
            last.set("text", label)
            self.assertEqual(cyclist.switches(self.root)["Left Y"], expected)
        last.set("text", "Front shift down")
        apply.set("enabled", "true")
        with self.assertRaises(ValueError):
            cyclist.switches(self.root)
        apply.set("enabled", "false")
        for invalid in ["", "Skip", "unrecognized", "Rear shift next", "D-FLY Ch. 0", "D-FLY Ch. 5"]:
            last.set("text", invalid)
            with self.assertRaises(ValueError):
                cyclist.switches(self.root)
        last.set("text", "Front shift up")
        last.set("bounds", "[10,90][80,100]")
        with self.assertRaises(ValueError):
            cyclist.switches(self.root)

    def test_wireless_uses_only_the_connected_derailleur_card(self):
        node(self.root, "text_setting1", "Other setting")
        card = node(self.root, "constraint_layout")
        node(card, "text_label1", "Wireless settings")
        node(card, "text_model_no", "RD-R7150")
        mode = node(card, "text_setting1", "ANT/Bluetooth® LE")
        self.assertEqual(cyclist.wireless(self.root), {"Wireless": "ANT/Bluetooth LE"})
        for label in ("ANT", "Bluetooth® LE", "Off"):
            mode.set("text", label)
            self.assertEqual(cyclist.wireless(self.root)["Wireless"], label.replace("®", ""))
        mode.set("text", "Unexpected value")
        with self.assertRaises(ValueError):
            cyclist.wireless(self.root)
        mode.set("text", "ANT/Bluetooth LE")
        cyclist.one(cyclist.nodes(self.root, "text_state")).set("text", "Disconnected")
        with self.assertRaises(ValueError):
            cyclist.wireless(self.root)

    def test_other_apps_and_password_fields_are_rejected(self):
        for attrs in [{"package": "another.app"}, {"password": "true"}]:
            field = node(self.root, "field", **attrs)
            response = SimpleNamespace(stdout=ET.tostring(self.root))
            with patch("tools.cyclist.subprocess.run", return_value=response), self.assertRaises(ValueError):
                cyclist.screen()
            self.root.remove(field)

    def test_disabled_multi_does_not_infer_hidden_settings(self):
        node(self.root, "button_apply", enabled="false")
        switch = node(self.root, "switch_setting", checked="false")
        with self.assertRaises(ValueError):
            cyclist.multi(self.root)
        node(self.root, "text_title", "Gear-shifting interval")
        self.assertEqual(cyclist.multi(self.root), {"Multi-shift": "Off"})
        switch.set("checked", "unknown")
        with self.assertRaises(ValueError):
            cyclist.multi(self.root)

    def test_multi_requires_clean_form_and_one_limit(self):
        apply = node(self.root, "button_apply", enabled="false")
        node(self.root, "switch_setting", checked="true")
        node(self.root, "text_title", "Gear-shifting interval")
        node(self.root, "text_value", "Normal")
        node(self.root, "text_title", "No limit", y=20)
        node(self.root, "check_box", y=21, checked="true")
        self.assertEqual(cyclist.multi(self.root)["Limit"], "No limit")
        apply.set("enabled", "true")
        with self.assertRaises(ValueError):
            cyclist.multi(self.root)
        apply.set("enabled", "false")
        node(self.root, "check_box", checked="true")
        with self.assertRaises(ValueError):
            cyclist.multi(self.root)

    def test_only_checked_tooth_counts(self):
        node(node(self.root, "toolbar"), "text_title", "Synchronized shift")
        for name, checked in [("52 - 36T", "false"), ("50 - 34T", "true"), ("11 - 34T", "true")]:
            card = node(self.root, "layout_wrapper")
            node(card, "text_name", name)
            node(card, "check_box", checked=checked)
        self.assertEqual(cyclist.teeth(self.root), {"Chainrings": "50 - 34T", "Cassette": "11 - 34T"})

    def test_clipped_profile_does_not_replace_center(self):
        for slot, title, up, down in [
            ("s1", "Semi-Synchronized Shift", ("Front up", "Rear down 2 gear"), ("Front down", "Rear up 1 gear")),
            ("s2", "Synchronized shift", ("34 x 17 (2.00)", "50 x 21 (2.38)"), ("50 x 30 (1.67)", "34 x 24 (1.42)")),
        ]:
            pager = node(self.root, "view_pager_" + slot, left=0, right=100)
            node(pager, "text_title_type_pager", "Other", left=90, right=100)
            node(pager, "text_title_type_pager", title)
            node(pager, "text_shift_limit", "Slow", left=0, right=5)
            node(pager, "text_shift_limit", "Normal" if slot == "s1" else "Very Slow")
            for direction, (start, end) in [("up", up), ("down", down)]:
                node(pager, "text_" + direction, start)
                node(pager, "text_" + direction + "_set_value", end)
        self.assertEqual(cyclist.profiles(self.root), {
            "S1 interval": "Normal", "S2 interval": "Very slow",
            "S1 front up": "Rear down 2", "S1 front down": "Rear up 1",
            "S2 up": "34×17 → 50×21", "S2 down": "50×30 → 34×24",
        })

    def test_offsets_follow_row_titles_and_bounds(self):
        for y, title, offset in [(0, "Gear usage rate", ""), (20, "Rear shifting unit", "−2"),
                                 (40, "front shifting unit", "0")]:
            node(self.root, "text_title", title, y=y)
            field = node(self.root, "text_value", offset, y=y)
        self.assertEqual(cyclist.adjustments(self.root), {"Front adjustment": "0", "Rear adjustment": "-2"})
        field.set("text", "19")
        with self.assertRaises(ValueError):
            cyclist.adjustments(self.root)
