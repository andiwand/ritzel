import unittest

from ritzel_di2 import Gear, Session, uuid


class SessionTest(unittest.TestCase):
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
