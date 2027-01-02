"""Simulated PCE notifications. No Bluetooth or login required."""

import asyncio
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from ritzel_di2 import parse_rear_response, parse_unit_write, rear_queries
from tools.unit_settings import CheckError, LEVER_COMMAND, RearSettingsCheck, RESPONSE


VERSION = bytes.fromhex("33012e440000ffffffff")
SAMPLES = (
    ("00130b5400", "330b5603", "Interval", "Normal"),
    ("00130b6400", "330b6602ff", "Multi-shift limits", "2 / No limit"),
    ("00130b6c00", "330b6e09", "Multi-shift mask", "9"),
    ("00130bb400", "330bb60201", "Cassette", "11 - 34T"),
    ("00130b1400", "330b16ff12", "Rear adjustment", "-1"),
    ("00134054ff", "33405603", "Wireless", "ANT/Bluetooth LE"),
    ("00130b7c01020000", "330b7e01020a02", "Gear control front 1", "Max 10 / substitute 2"),
    ("00130b7c02020000", "330b7e0202ff00", "Gear control front 2", "Max FF / substitute 0"),
)


class RearReadTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.provider = SimpleNamespace(PCE_COMMAND=LEVER_COMMAND, PCE_RESPONSE=RESPONSE,
                                        SESSION_CLOSER=(("exit", b"close"),))
        self.link = SimpleNamespace(send_opener=AsyncMock(), write=AsyncMock())
        self.enterContext(patch.object(RearSettingsCheck, "make_link", return_value=self.link))
        self.reader = RearSettingsCheck(self.provider)
        self.link.send_opener.side_effect = lambda _: self.reader.receive(None, VERSION)
        self.client = SimpleNamespace(is_connected=True, write_gatt_char=AsyncMock(side_effect=self.answer))
        self.frames = {bytes.fromhex(q): bytes.fromhex(r).ljust(10, b"\xee") for q, r, _, _ in SAMPLES}

    def answer(self, characteristic, request, response):
        self.assertEqual(characteristic, LEVER_COMMAND)
        self.assertTrue(response)
        self.reader.receive(None, self.frames[request])

    async def test_fixed_reads_and_exit(self):
        self.assertEqual(rear_queries(), tuple((name, bytes.fromhex(q)) for q, _, name, _ in SAMPLES))
        result = await self.reader.read(self.client)
        self.assertEqual(result, {name: value for _, _, name, value in SAMPLES})
        self.assertEqual([c.args[1] for c in self.client.write_gatt_char.call_args_list], list(self.frames))
        self.link.write.assert_awaited_once_with(self.client, "exit", b"close")
        self.assertFalse(self.reader.listening)
        with self.assertRaises(CheckError):
            await self.reader.read(self.client)
        self.assertEqual(self.link.send_opener.await_count, 1)

    async def test_empty_and_unknown_answers_are_omitted(self):
        self.frames[bytes.fromhex("00130b5400")] = bytes.fromhex("330b5703000000000000")
        self.frames[bytes.fromhex("00130bb400")] = bytes.fromhex("330bb6ffff0000000000")
        result = await self.reader.read(self.client)
        self.assertEqual(self.reader.missing, ["Interval", "Cassette"])
        self.assertEqual(len(result), 6)

    async def test_wrong_chainring_aborts_both_rows(self):
        small, large = list(self.frames)[-2:]
        self.frames[large] = self.frames[small]
        self.assertIsNone(parse_rear_response(large, self.frames[large]))
        with self.assertRaisesRegex(CheckError, "wrong chainring"):
            await self.reader.read(self.client)
        self.link.write.assert_awaited_once()

    async def test_missing_setup_version(self):
        self.link.send_opener.side_effect = None
        with self.assertRaisesRegex(CheckError, "Missing setup version"):
            await self.reader.read(self.client)
        self.client.write_gatt_char.assert_not_called()
        self.link.write.assert_awaited_once()

    async def test_wrong_characteristic_or_binding_stops_before_setup(self):
        self.reader.queries = self.reader.queries[::-1]
        with self.assertRaisesRegex(CheckError, "Unexpected read requests"):
            await self.reader.read(self.client)
        self.provider.PCE_COMMAND = "other"
        with self.assertRaisesRegex(CheckError, "characteristics"):
            await self.reader.read(self.client)
        self.link.send_opener.assert_not_called()
        self.client.write_gatt_char.assert_not_called()

    async def test_unexpected_or_duplicate_response_stops_immediately(self):
        first, second, *_ = self.frames.values()
        for replies in [(first, first), (second,), (first[:-1],)]:
            reader = RearSettingsCheck(self.provider)
            self.link.send_opener.side_effect = lambda _: reader.receive(None, VERSION)

            def unexpected(*_, **kwargs):
                for frame in replies:
                    reader.receive(None, frame)

            self.client.write_gatt_char.side_effect = unexpected
            with self.assertRaisesRegex(CheckError, "Unexpected or duplicate"):
                await reader.read(self.client)
        self.assertEqual(self.client.write_gatt_char.await_count, 3)
        self.assertEqual(self.link.write.await_count, 3)

    async def test_disconnect_stops_after_first_request(self):
        def disconnect(*args, **kwargs):
            self.answer(*args, **kwargs)
            self.reader.disconnected(None)

        self.client.write_gatt_char.side_effect = disconnect
        with self.assertRaisesRegex(CheckError, "interrupted"):
            await self.reader.read(self.client)
        self.client.write_gatt_char.assert_awaited_once()
        self.assertFalse(self.reader.listening)

    async def test_wrong_version_blocks_requests(self):
        self.link.send_opener.side_effect = lambda _: self.reader.receive(None, bytes.fromhex("33012e450000ffffffff"))
        with self.assertRaisesRegex(CheckError, "Unexpected setup firmware"):
            await self.reader.read(self.client)
        self.client.write_gatt_char.assert_not_called()
        self.link.write.assert_awaited_once()

    async def test_timeout_exits_without_retry(self):
        self.client.write_gatt_char.side_effect = TimeoutError
        with self.assertRaisesRegex(CheckError, "Timed out reading Interval"):
            await self.reader.read(self.client)
        self.client.write_gatt_char.assert_awaited_once()
        self.link.write.assert_awaited_once()

    async def test_cancellation_and_exit_failure(self):
        self.client.write_gatt_char.side_effect = asyncio.CancelledError
        with self.assertRaises(asyncio.CancelledError):
            await self.reader.read(self.client)
        self.link.write.assert_awaited_once()
        self.reader = RearSettingsCheck(self.provider)
        self.client.write_gatt_char.side_effect = self.answer
        self.link.write.side_effect = OSError
        with self.assertRaisesRegex(CheckError, "exit unconfirmed"):
            await self.reader.read(self.client)

    def test_decoders_keep_operations_separate(self):
        self.assertEqual(parse_unit_write(bytes.fromhex("0bb01200")), ("Cassette", "11 - 34T"))
        self.assertIsNone(parse_unit_write(bytes.fromhex("0bb00201")))
        for request, frame in self.frames.items():
            self.assertIsNone(parse_rear_response(request, frame[:-1]))
            self.assertIsNone(parse_rear_response(request[2:], frame))
            self.assertIsNone(parse_unit_write(request))
