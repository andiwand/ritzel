"""Replay synthetic Android log records without Bluetooth or phone access."""

from io import BytesIO
from pathlib import Path
from struct import pack
import tempfile
import unittest
from unittest.mock import patch

from tools.native_buttons import main
from tools.switch_log import switch_events
from tools.switches import CheckError

HEADER = b"btsnoop\0" + pack(">II", 1, 1002)
FRAMES = """
00134120010103000000 3341180102e3e0e001ff 334122010303430000ff 3341180122e3e0e001ff
00134120000103000000 3341180005e4e0e001ff 334122000303430000ff 3341180025e4e0e001ff
0013412001011121ff4000 33411801e203e0e001ff 33412201031121ff40ff 33411801ef23e0e001ff
0013412001011101ff0000 33411801ef03e0e001ff 33412201031101ff00ff 33411801e223e0e001ff
""".split()


def record(value, time, connection=1, handle=None):
    rx = not value.startswith("00")
    att = bytes([0x1B if rx else 0x12, handle or (3 if rx else 4), 0]) + bytes.fromhex(value)
    packet = b"\x02" + pack("<HHHH", connection, len(att) + 4, len(att), 4) + att
    return pack(">IIIIQ", len(packet), len(packet), rx, 0, time) + packet


class FilterTest(unittest.IsolatedAsyncioTestCase):
    def test_isolate_one_link(self):
        pair = record(FRAMES[0], 1234) + record(FRAMES[1], 1544)
        rows = switch_events(BytesIO(HEADER + record("0022", 900) + pair))
        self.assertEqual(rows, [{"us": 0, "kind": "request", "value": FRAMES[0]},
                                {"us": 310, "kind": "paddles", "value": FRAMES[1]}])
        for log in [b"", HEADER + pair[:-1], HEADER + pair + record(FRAMES[2], 1700, connection=2),
                    HEADER + pair + record(FRAMES[2], 1700, handle=7)]:
            with self.assertRaises(ValueError):
                switch_events(BytesIO(log))

    def test_short_switch_writes_cannot_disappear(self):
        start = HEADER + record(FRAMES[0], 10) + record(FRAMES[1], 20)
        for sample in (FRAMES[8], FRAMES[9]):
            for length in range(2, len(sample), 2):
                with self.assertRaises(ValueError):
                    switch_events(BytesIO(start + record(sample[:length], 30)))
        fragment = bytearray(record(FRAMES[8], 30))
        fragment[29] += 1
        with self.assertRaises(ValueError):
            switch_events(BytesIO(start + fragment))

    async def test_only_a_complete_offline_replay_can_save(self):
        folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch("tools.native_buttons.Path", return_value=folder))
        self.enterContext(patch("tools.native_buttons.check_backup"))
        provider = self.enterContext(patch("tools.check_login.load_provider"))
        log = folder / "test.log"
        data = HEADER + record("0022", 1) + b"".join(record(v, i + 10) for i, v in enumerate(FRAMES))
        log.write_bytes(data[:-1] + b"\x00")
        with self.assertRaises(CheckError):
            await main("verify", None, snoop=log)
        log.write_bytes(data)
        for action in ("change", "restore"):
            with self.assertRaises(CheckError):
                await main(action, None, snoop=log)
        self.assertFalse(list(folder.glob("*.json")))
        await main("verify", None, snoop=log)
        saved, = folder.glob("*.json")
        self.assertNotIn("0022", saved.read_text())
        await main("verify", None, recording=saved)
        provider.assert_not_called()
