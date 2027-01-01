import unittest

from ritzel_di2 import (
    Gear, PaddleReader, Session, SwitchReport, SwitchSample,
    parse_setting, parse_switch_report, parse_unit_reply, shifter_slots, uuid,
)


class SessionTest(unittest.TestCase):
    def test_gear_settings(self):
        session = Session()
        session.connect()
        session.ready()
        report = bytearray.fromhex("00 05 ff 02 02 07 0c 00 00 00 00 f8 08 06 00 12 00")
        result = session.receive("gears", report)
        self.assertEqual((result.shift_mode, result.chainrings, result.cassette), ("S1", "50 - 34T", "11 - 34T"))
        report[6] = 11
        result = session.receive("gears", report)
        self.assertIsNone(result.shift_mode)
        self.assertIsNone(result.chainrings)
        self.assertIsNone(result.cassette)

    def test_settings_notification(self):
        frame = bytes.fromhex("000ab00600ffff000123")
        self.assertEqual(parse_setting(frame), ("Chainrings", "50 - 34T"))
        self.assertEqual(parse_setting(bytes.fromhex("00261050000000000000")), ("Battery 26 10", "80"))
        self.assertIsNone(parse_setting(frame[:-1]))
        self.assertIsNone(parse_setting(bytes(10)))

    def test_provisional_multi_shift_and_adjustments(self):
        def read(params):
            return parse_setting(bytes.fromhex(params).ljust(10, b"\xff"))

        self.assertEqual(read("000b5403"), ("Interval", "Normal"))
        self.assertEqual(read("000b6c09"), ("Multi-shift mask", "9"))
        self.assertEqual(read("000b640302"), ("Multi-shift limits", "3 / 2"))
        self.assertEqual(read("000b14fe12"), ("Rear adjustment", "-2"))
        self.assertEqual(read("00405403"), ("Wireless", "ANT/Bluetooth LE"))
        self.assertIsNone(read("000b14ff12"))
        self.assertIsNone(read("000b6402ff"))

    def test_explicit_replies_use_the_cyclist_parameter_layout(self):
        for sample, expected in [
            ("0bb40201", ("Cassette", "11 - 34T")),
            ("0b14ff12", ("Rear adjustment", "-1")),
            ("0b6402ff", ("Multi-shift limits", "2 / No limit")),
            ("0b5403", ("Interval", "Normal")),
            ("405403", ("Wireless", "ANT/Bluetooth LE")),
            ("0b540300", None), ("0b6402", None), ("0b5003", None),
        ]:
            self.assertEqual(parse_unit_reply(bytes.fromhex(sample)), expected)

    def test_battery_slots_require_two_unique_sides(self):
        self.assertEqual(shifter_slots(bytes.fromhex("06121100000f")), (1, 0))
        self.assertEqual(shifter_slots(bytes.fromhex("060011001200")), (1, 3))
        for invalid in ("06121111000f", "06120000000f", "04121100000f", "061211"):
            self.assertIsNone(shifter_slots(bytes.fromhex(invalid)))

    def test_r7170_taps(self):
        # Observed X/Y samples with synthetic slots, other switches and trailing bytes.
        reader = PaddleReader()
        taps = []
        for slot, pairs in (
            (7, "02e3 42e3 42e3 22e3 e203 e243 e223"),
            (0, "05e4 45e4 45e4 25e4 e504 e544 e524"),
        ):
            for pair in pairs.split():
                frame = bytes.fromhex(f"334118 {slot:02x} {pair} ffff 0000")
                if tap := reader.receive(frame):
                    taps.append(tap)
        self.assertEqual(taps, [(7, 2, 3), (7, 2, 3), (0, 5, 4), (0, 5, 4)])

    def test_taps_do_not_cross_sessions(self):
        first = PaddleReader()
        self.assertIsNone(first.receive(bytes.fromhex("3341180702e3ffff0000")))
        release = bytes.fromhex("3341180722e3ffff0000")
        self.assertIsNone(PaddleReader().receive(release))
        with self.assertRaises(ValueError):
            first.receive(bytes.fromhex("3341180722e4ffff0000"))
        self.assertIsNone(first.receive(release))

    def test_switch_report(self):
        frame = bytes.fromhex("3341180700e4ff4501ff")
        self.assertEqual(parse_switch_report(frame), SwitchReport(7, (
            SwitchSample(0, 0), SwitchSample(4, 7), None, SwitchSample(5, 2),
        )))
        for invalid in (frame[:-1], frame + b"\x00", bytes(10)):
            self.assertIsNone(parse_switch_report(invalid))

    def test_isolation_and_validation(self):
        session = Session()
        demo = session.simulate()
        self.assertTrue(demo.simulated)
        self.assertEqual(len(demo.demo_profile["components"]), 5)
        self.assertEqual(demo.demo_profile["settings"]["adjustment"]["rear"], -2)
        with self.assertRaises(TypeError):
            demo.demo_profile["settings"]["multiShift"] = False
        for scenario in ("missing", "failure", "disconnected", "wrongDevice"):
            self.assertIsNone(session.simulate(scenario).demo_profile)
        self.assertEqual(session.simulate("lowBattery").battery, 12)
        self.assertEqual(session.simulate("badPacket").problem, "invalidLength")
        self.assertIsNone(session.connect().demo_profile)
        self.assertEqual(session.ready().phase, "connected")
        self.assertEqual(session.receive("battery", b"\x00").battery, 0)
        self.assertEqual(session.receive("battery", b"\xff").problem, "invalidValue")
        self.assertEqual(session.receive("firmware", b"4.1").firmware, "4.1")
        self.assertEqual(session.receive("model", b"a" * 65).problem, "invalidLength")
        self.assertEqual(session.disconnect(), Session().snapshot)
        self.assertEqual(session.receive("battery", b"\x55").problem, "outOfOrder")
        self.assertEqual(uuid("gears")[1], "00002ac1-5348-494d-414e-4f5f424c4500")
        with self.assertRaises(ValueError):
            session.receive("serial", b"")
        with self.assertRaises(TypeError):
            session.receive("battery", 1)

    def test_gear(self):
        session = Session()
        session.connect()
        session.ready()
        packet = bytearray(17)
        packet[3:7] = [255, 255, 5, 12]
        result = session.receive("gears", packet)
        self.assertEqual(result.rear, Gear(5, 12))
        self.assertIsNone(result.unverified_front)
        self.assertEqual(session.receive("gears", memoryview(packet)[:6]), result)
        cells = session.receive("gears", bytes([6, 0x12, 0x11, 0, 0, 7]))
        self.assertEqual((cells.left_cell, cells.right_cell), ("low", "high"))
        self.assertIsNone(session.disconnect().right_cell)
