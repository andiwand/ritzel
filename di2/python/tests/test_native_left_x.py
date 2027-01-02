"""Simulate the complete native trial with the measured switch exchanges."""

import asyncio
from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from tools import check_login as login
from tools.native_buttons import NativeButtons, main
from tools.switches import LEVER_COMMAND, LEVER_RESPONSE, CheckError, LeverCheck

CHANGE = "0013412001011121ff4000"
RESTORE = "0013412001011101ff0000"


def exchange(text):
    return [bytes.fromhex(value) for value in text.split()]


UP = exchange("00134120010103000000 3341180102e3e0e001ff 334122010303430000ff 3341180122e3e0e001ff")
NEXT = exchange("00134120010103000000 334118010fe3e0e001ff 334122010303430000ff 334118012fe3e0e001ff")
RIGHT = exchange("00134120000103000000 3341180005e4e0e001ff 334122000303430000ff 3341180025e4e0e001ff")
SET = exchange(CHANGE + " 33411801e203e0e001ff 33412201031121ff40ff 33411801ef23e0e001ff")
UNDO = exchange(RESTORE + " 33411801ef03e0e001ff 33412201031101ff00ff 33411801e223e0e001ff")


# Synthetic right Y change to RD function. The rider holds X through the echo.
RIGHT_SET = exchange("0013412000011130ff1000 3341180005e4e0e001ff 33412200031130ff10ff 3341180025e9e0e001ff")
RIGHT_UNDO = exchange("0013412000011132ff0000 3341180005e9e0e001ff 33412200031132ff00ff 3341180025e4e0e001ff")
RIGHT_RD = [RIGHT[0], RIGHT_UNDO[1], RIGHT[2], RIGHT_SET[3]]


class NativeTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.provider = SimpleNamespace(
            PCE_COMMAND=LEVER_COMMAND, PCE_RESPONSE=LEVER_RESPONSE, SESSION_CLOSER=[("exit", b"close")]
        )
        self.link = SimpleNamespace(send_opener=AsyncMock(side_effect=self.opener), write=AsyncMock())
        self.enterContext(patch.object(LeverCheck, "make_link", return_value=self.link))
        self.enterContext(patch("tools.switches.SLOT_WAIT", 0))
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.recording = Path(folder) / "switches.json"
        self.enterContext(patch("tools.native_buttons.Path", return_value=Path(folder)))
        self.client = SimpleNamespace(is_connected=True, start_notify=AsyncMock(side_effect=self.battery),
                                      stop_notify=AsyncMock(), write_gatt_char=AsyncMock(side_effect=self.send))
        self.reader = NativeButtons(self.provider, "change")
        self.records = [UP, RIGHT, SET, NEXT, RIGHT]
        self.layout = bytes.fromhex("06121100000f")
        self.version = bytes.fromhex("33012e44000000000000")
        self.sent = []
        self.loss = None

    def opener(self, client):
        self.reader.receive(None, self.version)

    def battery(self, _, notify):
        notify(None, self.layout)

    def send(self, char, data, response):
        self.assertEqual(char, self.provider.PCE_COMMAND)
        self.assertTrue(response)
        expected, *replies = self.records.pop(0)
        self.sent.append(data)
        self.assertEqual(data, expected)
        for i, frame in enumerate(replies):
            if len(data) == 11 and self.loss == i:
                self.client.is_connected = False
                self.reader.disconnected(None)
                return
            self.reader.receive(None, bytearray(frame))

    def record(self, events):
        kinds = ["request", "paddles", "version", "paddles"]
        rows = [{"us": i, "kind": kinds[i % 4], "value": frame.hex()} for i, frame in enumerate(events)]
        self.recording.write_text(json.dumps(rows))

    async def test_right_y_change_and_restore_use_right_slot_and_readback(self):
        self.record(UP + RIGHT + RIGHT_SET + RIGHT_UNDO)
        for action, old, write, new, result in (
            ("change", RIGHT, RIGHT_SET, RIGHT_RD, (5, 9)),
            ("restore", RIGHT_RD, RIGHT_UNDO, RIGHT, (5, 4)),
        ):
            self.reader = NativeButtons(self.provider, action, "Right Y", "RD function", self.recording)
            self.records = [UP, old, write, UP, new]
            self.sent.clear()
            self.assertEqual(await self.reader.read(self.client), ((2, 3), result))
            self.assertEqual(self.sent, [UP[0], RIGHT[0], write[0], UP[0], RIGHT[0]])
            self.assertIn("Right Y", self.reader.description)
            self.assertFalse(self.records)

    async def test_offline_verification_never_loads_provider(self):
        self.record(UP + RIGHT + RIGHT + SET + UNDO)
        with patch("tools.native_buttons.check_backup"), patch.object(login, "load_provider") as load:
            await main("verify", None, recording=self.recording)
            load.assert_not_called()

    def test_new_assignment_requires_both_reads_and_both_directions(self):
        with self.assertRaises(CheckError):
            NativeButtons(self.provider, "change", "Right Y", "RD function")
        for events in [UP + RIGHT + SET + UNDO, UP + UP + RIGHT_SET + RIGHT_UNDO,
                       UP + RIGHT + RIGHT_SET, UP + RIGHT + RIGHT_UNDO + RIGHT_SET,
                       UP + RIGHT + RIGHT_SET + RIGHT_SET, UP + RIGHT + RIGHT_SET + RIGHT_UNDO[:-1]]:
            self.record(events)
            with self.assertRaises(CheckError):
                NativeButtons(self.provider, "change", "Right Y", "RD function", self.recording)
        self.assertFalse(self.sent)

    def test_each_recorded_frame_is_checked(self):
        frames = UP + RIGHT + RIGHT_SET + RIGHT_UNDO
        for i, frame in enumerate(frames):
            self.record(frames[:i] + [frame[:-1]] + frames[i+1:])
            with self.assertRaises(CheckError):
                NativeButtons(self.provider, "restore", "Right Y", "RD function", self.recording)
        self.assertFalse(self.sent)

    async def test_apply_once_and_read_back(self):
        self.assertEqual(await self.reader.read(self.client), ((15, 3), (5, 4)))
        self.assertEqual(self.sent, [UP[0], RIGHT[0], SET[0], NEXT[0], RIGHT[0]])
        self.link.write.assert_awaited_once_with(self.client, "exit", b"close")
        self.assertFalse(self.records)

    async def test_explicit_restore_and_y_read(self):
        self.reader = NativeButtons(self.provider, "restore")
        self.records = [NEXT, RIGHT, UNDO, [UP[0], SET[1], UP[2], UNDO[3]], RIGHT]
        self.assertEqual(await self.reader.read(self.client), ((2, 3), (5, 4)))
        self.assertEqual(self.sent, [NEXT[0], RIGHT[0], UNDO[0], UP[0], RIGHT[0]])

    async def test_x_press_with_hold_and_new_assignment_before_release(self):
        press = UP[1]
        hold = bytes.fromhex("334118014fe3e0e001ff")
        self.records[2] = [SET[0], press, SET[2], hold, NEXT[3]]
        self.assertEqual(await self.reader.read(self.client), ((15, 3), (5, 4)))
        self.assertEqual(self.sent.count(SET[0]), 1)

    async def test_mixed_press_and_release_are_uncertain(self):
        self.records[2] = [SET[0], UP[1], SET[2], SET[3]]
        with self.assertRaisesRegex(CheckError, "Unverified release"):
            await self.reader.read(self.client)
        self.assertEqual(self.sent.count(SET[0]), 1)
        self.link.write.assert_awaited_once()

    async def test_interrupted_after_send_exits_without_replay(self):
        def cancel(char, data, response):
            if data == SET[0]:
                raise asyncio.CancelledError()
            self.send(char, data, response)
        self.client.write_gatt_char.side_effect = cancel
        with self.assertRaises(asyncio.CancelledError):
            await self.reader.read(self.client)
        self.assertTrue(self.reader.attempted)
        self.assertEqual(self.client.write_gatt_char.await_count, 3)
        self.link.write.assert_awaited_once()

    async def test_read_only_never_sends_settings(self):
        self.reader = LeverCheck(self.provider)
        self.assertEqual(await self.reader.read(self.client), ((2, 3), (5, 4)))
        self.assertEqual(self.sent, [UP[0], RIGHT[0]])

    async def test_wrong_response_characteristic_stops_before_session(self):
        self.provider.PCE_RESPONSE = "other"
        with self.assertRaises(CheckError):
            await self.reader.read(self.client)
        self.link.send_opener.assert_not_awaited()
        self.assertFalse(self.sent)

    async def test_second_readback_failure_is_uncertain(self):
        self.records[-1] = [*RIGHT[:2], bytes(10), RIGHT[3]]
        def stop_after_bad_frame(char, request, response):
            self.send(char, request, response)
            if not self.records:
                self.reader.disconnected(None)
        self.client.write_gatt_char.side_effect = stop_after_bad_frame
        with self.assertRaises(CheckError):
            await self.reader.read(self.client)
        self.assertEqual(self.sent.count(SET[0]), 1)
        self.assertEqual(self.sent[-2:], [UP[0], RIGHT[0]])

    async def test_unexpected_characteristic_stops_before_opening(self):
        self.provider.PCE_COMMAND = "other"
        with self.assertRaises(CheckError):
            await self.reader.read(self.client)
        self.link.send_opener.assert_not_awaited()
        self.assertFalse(self.sent)

    async def test_different_right_firmware_blocks_left_write(self):
        self.records[1] = [*RIGHT[:2], bytes.fromhex("334122000303440000ff"), RIGHT[3]]
        with self.assertRaisesRegex(CheckError, "right lever firmware"):
            await self.reader.read(self.client)
        self.assertEqual(self.sent, [UP[0], RIGHT[0]])
        self.link.write.assert_awaited_once()

    async def test_readback_overrides_matching_echo(self):
        self.records[3] = UP
        output = StringIO()

        async def check(choice, provider, key, *, switches):
            self.reader = switches
            return await switches.read(self.client)

        with (
            patch("tools.native_buttons.check_backup"),
            patch.object(login, "load_provider", return_value=self.provider),
            patch.object(login, "select_bike", return_value=SimpleNamespace(name="test")),
            patch.object(login, "ask_owner", return_value=object()),
            patch.object(login, "check", side_effect=check),
            redirect_stdout(output),
            self.assertRaisesRegex(CheckError, "Readback mismatch"),
        ):
            await main("change", Path("test"))
        self.assertIn("Left X · Front shift up → Front shift up", output.getvalue())
        self.assertIn("No retry", output.getvalue())
        self.assertEqual(self.sent, [UP[0], RIGHT[0], SET[0], UP[0], RIGHT[0]])
        self.link.write.assert_awaited_once()

    async def test_wrong_version_and_layout_stop_before_request(self):
        self.version = bytes(10)
        with self.assertRaises(CheckError):
            await self.reader.read(self.client)
        self.assertFalse(self.sent)
        self.layout = bytes.fromhex("06111200000f")
        self.version = bytes.fromhex("33012e44000000000000")
        self.reader = NativeButtons(self.provider, "change")
        with self.assertRaises(CheckError):
            await self.reader.read(self.client)
        self.assertFalse(self.sent)

    async def test_already_changed_never_reapplies(self):
        self.records[0] = NEXT
        with self.assertRaises(CheckError):
            await self.reader.read(self.client)
        self.assertEqual(self.sent, [UP[0], RIGHT[0]])

    async def test_corrupt_backup_stops_before_change(self):
        with patch.object(login, "reference", return_value=None), self.assertRaises(CheckError):
            await self.reader.read(self.client)
        self.assertEqual(self.sent, [UP[0], RIGHT[0]])
        self.link.write.assert_awaited_once()

    async def test_wrong_echo_cannot_trigger_retry(self):
        self.records[2] = [*SET[:2], UNDO[2], SET[3]]
        with self.assertRaises(CheckError):
            await self.reader.read(self.client)
        self.assertEqual(self.sent, [UP[0], RIGHT[0], SET[0]])
        self.link.write.assert_awaited_once()

    async def test_link_loss_during_write_never_retries(self):
        for loss in range(3):
            self.loss = loss
            self.client.is_connected = True
            self.reader = NativeButtons(self.provider, "change")
            self.records = [UP, RIGHT, SET, NEXT, RIGHT]
            self.sent.clear()
            with self.assertRaises(CheckError):
                await asyncio.wait_for(self.reader.read(self.client), 1)
            self.assertEqual(self.sent, [UP[0], RIGHT[0], SET[0]])
            self.assertTrue(self.reader.attempted)
            self.link.write.assert_not_called()
