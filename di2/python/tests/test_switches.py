import asyncio
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from tools.switches import ButtonCheck, CheckError, SettingsCheck


def frame(slot, x, y):
    return bytes([0x33, 0x41, 0x18, slot, x, y, 0xff, 0xff, 0, 0])


class ButtonTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.provider = SimpleNamespace(
            COMMAND_MODE=("start", b"a"), SESSION_OPENER=(("enter", b"b"),),
            SESSION_CLOSER=(("exit", b"c"),), PCE_RESPONSE="switch", FREE_RESPONSE="settings",
            RESPONSES=("switch", "settings"), guard_write=Mock(),
        )
        self.enterContext(patch("tools.switches.SLOT_WAIT", 0))
        self.client = SimpleNamespace(
            is_connected=True, services=Mock(), start_notify=AsyncMock(), stop_notify=AsyncMock(),
        )
        self.link = SimpleNamespace(send_opener=AsyncMock(), write=AsyncMock())
        with patch.object(ButtonCheck, "make_link", return_value=self.link):
            self.reader = ButtonCheck(self.provider)

    def settings(self, *frames):
        self.enterContext(patch("tools.switches.SETTLE_TIME", 0))
        with patch.object(SettingsCheck, "make_link", return_value=self.link):
            reader = SettingsCheck(self.provider)

        def opener(_):
            for value in frames:
                reader.receive(None, bytes.fromhex(value))

        self.link.send_opener.side_effect = opener
        return reader

    async def test_only_consistent_fields_from_this_opener(self):
        reader = self.settings("000ab00600ffff000123", "000ab006000000000000", "000b0005000000000000",
                               "000b0006000000000000", "000b0005000000000000", "0000", "00404800ffffffffffff")
        self.assertEqual(reader.response, "settings")
        reader.receive(None, bytes.fromhex("000bb012000000000000"))
        self.assertEqual(await reader.read(self.client), {"Chainrings": "50 - 34T"})
        self.assertEqual(reader.conflicts, {"Active shift mode"})
        self.link.write.assert_awaited_once_with(self.client, "exit", b"c")
        self.client.start_notify.assert_not_called()
        reader.receive(None, bytes.fromhex("000bb012000000000000"))
        self.assertNotIn("Cassette", reader.fields)
        self.link.send_opener.side_effect = None
        with self.assertRaisesRegex(CheckError, "No consistent"):
            await reader.read(self.client)
        self.assertEqual(self.link.write.await_count, 2)

    async def test_settings_exit_failure_discards_result(self):
        reader = self.settings("000ab006000000000000")
        self.link.write.side_effect = OSError()
        with self.assertRaisesRegex(CheckError, "exit unconfirmed"):
            await reader.read(self.client)
        self.assertFalse(reader.listening)

    async def open(self):
        task = asyncio.create_task(self.reader.read(self.client))
        async with asyncio.timeout(1):
            while not self.reader.listening:
                await asyncio.sleep(0)
        return task

    def send(self, *frames):
        for data in frames:
            self.reader.receive(None, data)

    def battery_reports(self, *reports):
        def notify(_, callback):
            for value in reports:
                callback(None, bytes.fromhex(value))
        self.client.start_notify.side_effect = notify

    async def test_right_first_uses_battery_order(self):
        self.battery_reports("06121100000f", "06121100000f")
        task = await self.open()
        self.client.stop_notify.assert_awaited_once()
        self.send(frame(0, 0xe5, 4), frame(0, 0xe5, 0x44), frame(0, 0xe5, 0x24))
        self.send(frame(1, 0xe2, 3), frame(1, 0xe2, 0x43), frame(1, 0xe2, 0x23))
        self.assertEqual(await asyncio.wait_for(task, 1), ((2, 3), (5, 4)))

    async def test_slot_positions_override_function_and_press_order(self):
        self.battery_reports("060012001100")
        task = await self.open()
        self.send(frame(1, 2, 0xe3), frame(1, 0x22, 0xe3), frame(3, 5, 0xe4), frame(3, 0x25, 0xe4))
        self.assertEqual(await asyncio.wait_for(task, 1), ((5, 4), (2, 3)))

    async def test_remapped_left_x_is_visible_on_a_y_tap(self):
        self.battery_reports("06121100000f")
        task = await self.open()
        self.send(frame(1, 0xef, 3), frame(1, 0xef, 0x23))
        self.send(frame(0, 5, 0xe4), frame(0, 0x25, 0xe4))
        self.assertEqual(await asyncio.wait_for(task, 1), ((15, 3), (5, 4)))

    async def test_conflicting_layouts_abort_before_button_mode(self):
        self.battery_reports("06121100000f", "06111200000f")
        with self.assertRaisesRegex(CheckError, "positions changed"):
            await self.reader.read(self.client)
        self.link.send_opener.assert_not_called()
        self.link.write.assert_not_called()

    async def test_unexpected_slot_aborts_and_closes(self):
        self.battery_reports("06121100000f")
        task = await self.open()
        self.send(frame(3, 2, 0xe3), frame(3, 0x22, 0xe3))
        with self.assertRaisesRegex(CheckError, "Unexpected lever slot"):
            await task
        self.link.write.assert_awaited_once()

    async def test_timeout_reports_counts_and_closes(self):
        with patch("tools.switches.TAP_TIMEOUT", 0.05):
            task = await self.open()
            self.send(frame(3, 2, 0xe3), frame(3, 0x22, 0xe3))
            with self.assertRaisesRegex(CheckError, "2 notifications and 1 of 2 levers"):
                await task
        self.link.write.assert_awaited_once()

    def test_require_exit_before_opening(self):
        self.client.services.get_characteristic.side_effect = lambda name: (
            None if name == "exit" else SimpleNamespace(properties=["write", "notify"])
        )
        with self.assertRaises(CheckError):
            self.reader.preflight(self.client)
        self.link.send_opener.assert_not_called()

    async def test_unrelated_or_stale_reports_cannot_identify_a_lever(self):
        self.send(frame(0, 3, 0xe4))
        task = await self.open()
        self.send(bytes(10), frame(0, 0x25, 0xe3), frame(1, 0x45, 0xe3), frame(1, 0xff, 3))
        self.send(frame(7, 2, 0xe3), frame(7, 0x42, 0xe3), frame(7, 0x22, 0xe3))
        self.send(frame(0, 5, 0xe4), frame(0, 0x25, 0xe4))
        self.assertEqual(await asyncio.wait_for(task, 1), ((2, 3), (5, 4)))
        self.link.write.assert_awaited_once_with(self.client, "exit", b"c")

    async def test_mixed_levers_abort_and_close(self):
        task = await self.open()
        self.send(frame(2, 2, 0xe3), frame(1, 0xe5, 4))
        with self.assertRaisesRegex(CheckError, "Conflicting"):
            await task
        self.link.write.assert_awaited_once()

    async def test_one_y_tap_per_lever_keeps_cyclist_order(self):
        task = await self.open()
        self.send(frame(3, 0xe2, 3), frame(3, 0xe2, 0x23), frame(1, 0xe5, 4), frame(1, 0xe5, 0x24))
        self.assertEqual(await asyncio.wait_for(task, 1), ((2, 3), (5, 4)))

    async def test_cancellation_during_exit_waits_for_write(self):
        started = asyncio.Event()
        resume = asyncio.Event()

        async def close(*args):
            started.set()
            await resume.wait()

        self.link.write.side_effect = close
        task = await self.open()
        self.send(frame(0, 2, 0xe3), frame(0, 0x22, 0xe3), frame(1, 5, 0xe4), frame(1, 0x25, 0xe4))
        await asyncio.wait_for(started.wait(), 1)
        task.cancel()
        await asyncio.sleep(0)
        self.assertFalse(task.done())
        resume.set()
        with self.assertRaises(asyncio.CancelledError):
            await task

    async def test_inconsistent_codes_abort_and_close(self):
        task = await self.open()
        self.send(frame(2, 2, 0xe3), frame(2, 0x22, 0xe3), frame(2, 3, 0xe2), frame(2, 0x23, 0xe2))
        with self.assertRaisesRegex(CheckError, "changed"):
            await task
        self.link.write.assert_awaited_once()

    async def test_two_paddles_on_one_lever_do_not_finish(self):
        task = await self.open()
        self.send(frame(7, 2, 0xe3), frame(7, 0x22, 0xe3), frame(7, 0xe2, 3), frame(7, 0xe2, 0x23))
        self.assertFalse(self.reader.finished.is_set())
        self.send(frame(0, 5, 0xe4), frame(0, 0x25, 0xe4))
        self.assertEqual(await asyncio.wait_for(task, 1), ((2, 3), (5, 4)))

    async def test_lost_link_ends_session(self):
        task = await self.open()
        self.client.is_connected = False
        self.reader.disconnected(self.client)
        with self.assertRaisesRegex(CheckError, "interrupted"):
            await task
        self.link.write.assert_not_called()

    async def test_cancel_during_open_finishes_then_closes(self):
        started = asyncio.Event()
        resume = asyncio.Event()

        async def opener(client):
            started.set()
            await resume.wait()

        self.link.send_opener.side_effect = opener
        task = asyncio.create_task(self.reader.read(self.client))
        await started.wait()
        task.cancel()
        await asyncio.sleep(0)
        self.link.write.assert_not_called()
        resume.set()
        with self.assertRaises(asyncio.CancelledError):
            await task
        self.link.write.assert_awaited_once()

    async def test_link_loss_during_exit_discards_completed_taps(self):
        self.link.write.side_effect = lambda client, *_: self.reader.disconnected(client)
        task = await self.open()
        self.send(frame(0, 2, 0xe3), frame(0, 0x22, 0xe3), frame(1, 5, 0xe4), frame(1, 0x25, 0xe4))
        with self.assertRaisesRegex(CheckError, "exit unconfirmed"):
            await task

    async def test_exit_failure_overrides_success(self):
        self.link.write.side_effect = OSError("private")
        task = await self.open()
        self.send(frame(0, 2, 0xe3), frame(0, 0x22, 0xe3), frame(1, 5, 0xe4), frame(1, 0x25, 0xe4))
        with self.assertRaisesRegex(CheckError, "exit unconfirmed"):
            await task

    async def test_failed_opener_still_closes(self):
        self.link.send_opener.side_effect = TimeoutError
        with self.assertRaisesRegex(CheckError, "open button mode"):
            await self.reader.read(self.client)
        self.link.write.assert_awaited_once()

    async def test_disconnected_opener_never_prompts_for_a_tap(self):
        self.link.send_opener.side_effect = self.reader.disconnected
        self.reader.collect = AsyncMock()
        with self.assertRaisesRegex(CheckError, "interrupted"):
            await self.reader.read(self.client)
        self.reader.collect.assert_not_awaited()
        self.link.write.assert_not_awaited()

    async def test_cancel_during_taps_exits_once_and_discards_late_data(self):
        task = await self.open()
        self.send(frame(1, 2, 0xe3))
        task.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await task
        self.send(frame(1, 0x22, 0xe3))
        self.assertFalse(self.reader.listening)
        self.assertFalse(self.reader.codes)
        self.link.write.assert_awaited_once_with(self.client, "exit", b"c")

    async def test_comparison_never_enters_button_mode_without_automatic_sides(self):
        self.reader.require_slots = True
        with self.assertRaisesRegex(CheckError, "identify both levers"):
            await self.reader.read(self.client)
        self.link.send_opener.assert_not_called()
        self.link.write.assert_not_called()
