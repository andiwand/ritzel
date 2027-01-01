import unittest

from tools.setting_trial import review


def multi():
    original = ["0b5403", "0b6402ff", "0b6c03"]
    return [
        original, original[::-1], ["0b5004000000", "0b6002ff0000", "0b6803000000"],
        ["0b5404", "0b6402ff", "0b6c03"], ["0b5003000000"], original.copy(),
    ]


class SettingTrialTest(unittest.TestCase):
    def test_group_readback_includes_hidden_values(self):
        self.assertEqual(review(multi()), ("Interval", "Normal", "Fast", "Normal"))
        for index in (0, 1, 2, 3, 5):
            steps = multi()
            steps[index][1] = "0b6002030000" if index == 2 else "0b640203"
            with self.assertRaises(ValueError):
                review(steps)

    def test_preserve_other_direction_and_switch_bits(self):
        for command, reply, undo, index, name in [
            ("0b6003ff0000", "0b6403ff", "0b6002ff0000", 1, "Multi-shift limits"),
            ("0b6801000000", "0b6c01", "0b6803000000", 2, "Multi-shift mask"),
        ]:
            steps = multi()
            steps[2], steps[3], steps[4] = [command], steps[0].copy(), [undo]
            steps[3][index] = reply
            self.assertEqual(review(steps)[0], name)
            steps[2] = ["0b6003020000" if index == 1 else "0b6800000000"]
            steps[3][index] = "0b640302" if index == 1 else "0b6c00"
            with self.assertRaisesRegex(ValueError, "Both directional|Multiple switch"):
                review(steps)

    def test_invalid_or_unrelated_changes(self):
        for index, samples in [
            (0, []), (1, ["0b5403"]), (2, ["0b5004000001"]), (2, ["0b5404"]),
            (2, ["0b5004000000"] * 2), (2, ["405000"]), (3, ["0b5404"]),
            (4, ["0b5004000000"]), (5, ["bad hex"]), (5, [123]),
        ]:
            steps = multi()
            steps[index] = samples
            with self.assertRaises(ValueError):
                review(steps)
        steps = multi()
        steps[2][2], steps[3][2] = "0b6801000000", "0b6c01"
        with self.assertRaisesRegex(ValueError, "exactly one"):
            review(steps)

    def test_wireless_mode(self):
        steps = [[tag] for tag in ("405403", "405403", "405002", "405402", "405003", "405403")]
        self.assertEqual(review(steps), ("Wireless", "ANT/Bluetooth LE", "Bluetooth LE", "ANT/Bluetooth LE"))
        for bad in (steps[:-1], steps + [[]], {}, None):
            with self.assertRaises(ValueError):
                review(bad)
