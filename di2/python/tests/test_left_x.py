"""Simulated Cyclist screens. No physical input or ADB access."""

import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

from tools import cyclist as c
from tools import buttons as trial

CHANGED = trial.ORIGINAL | {"Left X": "Front next"}


def form(values):
    root = ET.Element("hierarchy")

    def node(parent, name, text="", top=0, **attrs):
        return ET.SubElement(parent, "node", {
            "resource-id": f"{c.PACKAGE}:id/{name}", "text": text,
            "bounds": f"[10,{top}][90,{top + 20}]", **attrs,
        })

    node(root, "text_title", "Switch")
    node(root, "button_apply", "APPLY", 400, enabled="true")
    cards = node(root, "recycler")
    labels = {code: name for name, code in c.SWITCH_FUNCTIONS.items()}
    for side in ("Left", "Right"):
        card = node(cards, "card")
        node(card, "text_switch_title", f"ST-R7170-{side[0]}")
        buttons = node(card, "recycler_switch_button")
        for key, y in (("X", 20), ("Y", 60)):
            node(buttons, "text_value", labels[values[f"{side} {key}"]], y)
    return root


class TrialTest(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ))
        self.output = self.enterContext(patch("sys.stdout", new_callable=io.StringIO))
        self.adb = self.enterContext(patch.object(c, "adb", side_effect=self.phone))
        self.backup = self.enterContext(patch.object(trial, "button_backup", return_value=trial.ORIGINAL))
        self.answers = self.enterContext(patch("builtins.input", side_effect=["", "APPLY"]))
        self.read = self.enterContext(patch.object(trial, "read_current", side_effect=[trial.ORIGINAL, CHANGED]))
        self.screen = self.enterContext(patch.object(c, "screen", return_value=form(CHANGED)))
        self.focus = f"mCurrentFocus= Window {c.PACKAGE}/activity".encode()

    def phone(self, *args):
        if args == ("get-serialno",):
            return b"private"
        if args == ("shell", "getprop", "ro.product.model"):
            return b"Pixel 9 Pro"
        if args == ("shell", "dumpsys", "package", c.PACKAGE):
            return b"  versionName=5.4.8"
        if args == ("shell", "dumpsys", "window"):
            return self.focus
        self.assertEqual(args, ("shell", "input", "tap", "50", "410"))

    def taps(self):
        return sum(call.args[:3] == ("shell", "input", "tap") for call in self.adb.call_args_list)

    def test_change_and_explicit_restore(self):
        trial.run(None, "change", "Left X", "Front next")
        self.assertIn("Left X · Front up → Front next", self.output.getvalue())
        self.assertEqual(self.taps(), 1)
        self.screen.return_value = form(trial.ORIGINAL)
        self.read.side_effect = [CHANGED, trial.ORIGINAL]
        self.answers.side_effect = ["", "APPLY"]
        trial.run(None, "restore", "Left X", "Front next")
        self.assertEqual(self.taps(), 2)
        self.assertIn("Left X · Front next → Front up", self.output.getvalue())
        self.assertNotIn("private", self.output.getvalue())

    def test_all_paddles_and_labels_round_trip_through_cyclist(self):
        self.assertEqual(set(trial.LABELS), set(c.SWITCH_FUNCTIONS.values()))
        count = 0
        for button, original in trial.ORIGINAL.items():
            for function, label in trial.LABELS.items():
                self.assertEqual(c.SWITCH_FUNCTIONS[label.casefold()], function)
                if original == function:
                    continue
                changed = trial.ORIGINAL | {button: function}
                for action, start, end in (("change", trial.ORIGINAL, changed), ("restore", changed, trial.ORIGINAL)):
                    self.screen.return_value = form(end)
                    self.read.side_effect = [start, end]
                    self.answers.side_effect = ["", "APPLY"]
                    trial.run(None, action, button, function)
                    count += 1
                    self.assertEqual(self.taps(), count)
        self.assertEqual(count, 72)

    def test_undo_uses_backed_up_assignment_and_checks_other_buttons(self):
        start = trial.ORIGINAL | {"Left Y": "D-FLY 1"}
        self.backup.return_value = start
        self.screen.return_value = form(start)
        self.read.side_effect = [start | {"Left Y": "RD function"}, start]
        trial.run(None, "restore", "Left Y", "RD function")
        self.assertEqual(self.taps(), 1)
        self.read.side_effect = [trial.ORIGINAL]
        with self.assertRaises(SystemExit):
            trial.run(None, "restore", "Left Y", "RD function")
        self.assertEqual(self.taps(), 1)

    def test_no_op_unknown_button_and_unsupported_function_stop_before_adb(self):
        for args in [("Right X", "Rear down"), ("Other", "Rear down"), ("Right Y", "Nothing")]:
            with self.assertRaises(ValueError):
                trial.run(None, "change", *args)
        self.backup.return_value = trial.ORIGINAL | {"Right X": "D-FLY 4"}
        with self.assertRaises(ValueError):
            trial.run(None, "change", "Left X", "Front next", original_only=True)
        self.adb.assert_not_called()

    def test_confirmation_does_not_cover_a_later_edit(self):
        self.screen.side_effect = [form(CHANGED), form(CHANGED | {"Left Y": "Front up"})]
        with self.assertRaises(ValueError):
            trial.run(None, "change", "Left X", "Front next")
        self.assertEqual(self.taps(), 0)

    def test_changed_app_version_stops_before_tap(self):
        def changed(*args):
            if args == ("shell", "dumpsys", "package", c.PACKAGE):
                return b"versionName=5.4.9"
            return self.phone(*args)
        self.adb.side_effect = changed
        with self.assertRaises(ValueError):
            trial.run(None, "change", "Left X", "Front next")
        self.assertEqual(self.taps(), 0)

    def test_ambiguous_window_or_package_suffix_never_taps(self):
        for focus in [self.focus + b"\nmCurrentFocus= other", self.focus.replace(b"Window ", b"Window other.")]:
            self.focus = focus
            self.answers.side_effect = ["", "APPLY"]
            self.read.side_effect = [trial.ORIGINAL]
            with self.assertRaises(ValueError):
                trial.run(None, "change", "Left X", "Front next")
        self.assertEqual(self.taps(), 0)

    def test_different_foreground_app(self):
        self.focus = b"mCurrentFocus= other"
        with self.assertRaises(ValueError):
            trial.run(None, "change", "Left X", "Front next")
        self.assertEqual(self.taps(), 0)

    def test_cancel_or_unexpected_start_never_taps(self):
        self.answers.side_effect = ["", ""]
        with self.assertRaises(SystemExit):
            trial.run(None, "change", "Left X", "Front next")
        self.read.side_effect = [CHANGED]
        with self.assertRaises(SystemExit):
            trial.run(None, "change", "Left X", "Front next")
        self.assertEqual(self.taps(), 0)

    def test_interrupted_readback_never_retries(self):
        self.read.side_effect = [trial.ORIGINAL, KeyboardInterrupt()]
        with self.assertRaises(KeyboardInterrupt):
            trial.run(None, "change", "Left X", "Front next")
        self.assertEqual(self.taps(), 1)

    def test_mismatch_never_retries(self):
        self.read.side_effect = [trial.ORIGINAL, trial.ORIGINAL]
        with self.assertRaisesRegex(SystemExit, "Readback differs"):
            trial.run(None, "change", "Left X", "Front next")
        self.assertEqual(self.taps(), 1)
        self.assertIn("Front up → Front up", self.output.getvalue())


class BackupTest(unittest.TestCase):
    def test_incomplete_firmware_stops_before_an_edit(self):
        with (
            patch("builtins.input", return_value=""),
            patch.object(c, "screen", return_value=form(trial.ORIGINAL)),
            patch.object(c, "switches", return_value=trial.ORIGINAL),
            patch.object(c, "firmware", return_value=trial.VERSIONS | {"ST-R7170-L": None}),
            patch.object(c, "save") as save,
        ):
            with self.assertRaises(ValueError):
                trial.read_current()
            save.assert_not_called()

    def test_requires_matching_components_and_original_assignments(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "backup.json"
            path.write_text("{}")
            for fields in (trial.ORIGINAL, trial.VERSIONS | CHANGED,
                           trial.ORIGINAL | trial.VERSIONS | {"ST-R7170-L": "4.4.0"}):
                with patch("subprocess.run") as validator, self.assertRaises(ValueError):
                    validator.return_value.stdout = json.dumps(fields)
                    trial.check_backup(path)
