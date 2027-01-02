"""Simulated login. No Bluetooth, passkeys, GUI or Swift Click checkout required."""

import asyncio
import json
from pathlib import Path
import tempfile
from io import StringIO
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

from bleak.exc import BleakError

from tools import check_login as login


class LoginTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.choice = SimpleNamespace(_device=object(), name="Test bike")
        self.frames = [bytes([i]) + bytes(16) for i in (1, 2)]
        self.provider = SimpleNamespace(
            AUTH_NONCE="challenge", AUTH_CONTROL="login",
            login_frames=Mock(return_value=self.frames),
            login_reply=lambda data: (data[0], bool(data[1])) if len(data) == 2 else None,
            guard_write=Mock(side_effect=lambda _, data: data),
        )
        self.client = SimpleNamespace(
            services=Mock(), is_connected=True, connect=AsyncMock(),
            disconnect=AsyncMock(side_effect=self.disconnect),
            read_gatt_char=AsyncMock(return_value=bytes(16)),
            start_notify=AsyncMock(), write_gatt_char=AsyncMock(side_effect=self.write),
        )
        self.factory = self.enterContext(patch.object(login, "BleakClient", return_value=self.client))
        self.credential = "7" * 6

    def disconnect(self):
        self.client.is_connected = False

    def reply(self, value):
        self.client.start_notify.call_args.args[1](None, value)

    def write(self, control, frame, response):
        self.assertEqual(control, "login")
        self.assertTrue(response)
        self.reply(bytes([frame[0], 1]))

    async def attempt(self):
        await login.check(self.choice, self.provider, self.credential)

    async def test_only_login_frames_and_explicit_disconnect(self):
        await self.attempt()
        self.assertEqual([c.args[1] for c in self.client.write_gatt_char.call_args_list], self.frames)
        self.assertEqual(self.provider.guard_write.call_count, 2)
        self.client.disconnect.assert_awaited_once()

    async def test_button_check_requires_successful_login(self):
        reader = SimpleNamespace(preflight=Mock(), disconnected=Mock(), read=AsyncMock())
        self.client.write_gatt_char.side_effect = lambda *a, **k: self.reply(bytes([1, 0]))
        with self.assertRaises(login.CheckError):
            await login.check(self.choice, self.provider, self.credential, switches=reader)
        reader.read.assert_not_called()
        self.client.disconnect.assert_awaited_once()

    async def test_unit_reads_have_their_own_source_and_prompt(self):
        reader = SimpleNamespace(preflight=Mock(), disconnected=Mock(), missing=["Cassette"],
                                 read=AsyncMock(return_value={"Multi-shift limits": "2 / No limit"}))
        with (
            tempfile.TemporaryDirectory() as folder,
            patch.object(login, "load_provider", return_value=self.provider),
            patch.object(login, "RearSettingsCheck", return_value=reader),
            patch.object(login, "ask_owner", return_value=self.credential) as prompt,
            patch.object(login, "scan", return_value=[self.choice]),
            patch.object(login, "Path", return_value=Path(folder)),
            patch("sys.stdout", new_callable=StringIO) as output,
        ):
            await login.main(units=True)
            self.assertTrue(prompt.call_args.kwargs["units"])
            self.assertIn("Cassette · No recognized value", output.getvalue())
            [path] = Path(folder).glob("units-*.json")
            record = json.loads(path.read_text())
            self.assertEqual(record["source"], "Di2 unit replies")
            self.assertEqual(record["readings"], {"Multi-shift limits": "2 / No limit"})
            self.assertIn("capturedAt", record)

    async def test_settings_save_only_after_disconnect(self):
        fields = {"Cassette": "11 - 34T"}
        reader = SimpleNamespace(preflight=Mock(), disconnected=Mock(), conflicts=set(),
                                 read=AsyncMock(return_value=fields))
        with (
            tempfile.TemporaryDirectory() as folder,
            patch.object(login, "load_provider", return_value=self.provider),
            patch.object(login, "SettingsCheck", return_value=reader),
            patch.object(login, "ask_owner", return_value=self.credential) as prompt,
            patch.object(login, "scan", return_value=[self.choice]),
            patch.object(login, "Path", return_value=Path(folder)),
            patch("sys.stdout", new_callable=StringIO) as output,
        ):
            self.client.disconnect.side_effect = OSError()
            with self.assertRaisesRegex(login.CheckError, "Disconnection"):
                await login.main(settings=True)
            self.assertFalse(list(Path(folder).iterdir()))
            self.client.disconnect.side_effect = self.disconnect
            await login.main(settings=True)
            self.assertTrue(prompt.call_args.kwargs["settings"])
            [path] = Path(folder).glob("settings-*.json")
            record = json.loads(path.read_text())
            self.assertEqual(record["source"], "Di2 settings")
            self.assertEqual(record["readings"], fields)
            self.assertEqual(record["date"], record["capturedAt"][:10])
            self.assertNotIn(self.credential, output.getvalue())
            self.assertNotIn(self.choice.name, output.getvalue())

    async def test_switch_output_uses_cyclist_labels_and_preserves_unknowns(self):
        reader = SimpleNamespace(
            preflight=Mock(), disconnected=Mock(), read=AsyncMock(return_value=((2, 3), (5, 31)))
        )
        with (
            patch.object(login, "load_provider", return_value=self.provider),
            patch.object(login, "ButtonCheck", return_value=reader),
            patch.object(login, "ask_owner", return_value=self.credential) as prompt,
            patch.object(login, "scan", return_value=[self.choice]),
            patch("sys.stdout", new_callable=StringIO) as output,
        ):
            await login.main(switches=True)
        prompt.assert_called_once_with(self.choice.name, switches=True, save_switches=False, settings=False, units=False)
        reader.read.assert_awaited_once_with(self.client)
        self.client.disconnect.assert_awaited_once()
        self.assertIn("Left X · Front shift up (2)", output.getvalue())
        self.assertIn("Right X · Rear shift down (5)", output.getvalue())
        self.assertIn("Right Y · Unknown (31)", output.getvalue())
        self.assertNotIn(self.credential, output.getvalue())
        self.assertNotIn(self.choice.name, output.getvalue())

    def test_live_file_contains_only_recognized_functions(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            for result in [((2, 3), (5, 31)), ((2,), (3, 5, 4)), ((2, 3),)]:
                with self.assertRaises(login.CheckError):
                    login.save_paddles(directory, result)
            self.assertFalse(list(directory.iterdir()))
            path = login.save_paddles(directory, ((2, 3), (5, 4)))
            record = json.loads(path.read_text())
            self.assertEqual(record["source"], "Live paddles")
            self.assertEqual(record["date"], record["capturedAt"][:10])
            self.assertEqual(record["readings"], {
                "Left X": "Front up", "Left Y": "Front down", "Right X": "Rear down", "Right Y": "Rear up",
            })
            with self.assertRaises(login.CheckError):
                login.reference(path)

    async def test_only_export_identified_paddles_after_disconnect(self):
        with (
            patch.object(login, "load_provider", return_value=self.provider),
            patch.object(login, "ButtonCheck") as reader,
            patch.object(login, "ask_owner", return_value=self.credential),
            patch.object(login, "scan", return_value=[self.choice]),
            patch.object(login, "save_paddles") as export,
        ):
            reader.return_value.read = AsyncMock(return_value=((2, 3), (5, 4)))
            self.client.disconnect.side_effect = BleakError("private")
            with self.assertRaisesRegex(login.CheckError, "Disconnection not confirmed"):
                await login.main(switches=True, save_switches=True)
            reader.assert_called_once_with(self.provider, require_slots=True)
            export.assert_not_called()

    async def test_refusal_or_wrong_order_stops_immediately(self):
        for response in (bytes([1, 0]), bytes([2, 1])):
            with self.subTest(response=response):
                self.client.is_connected = True
                self.client.write_gatt_char.reset_mock()
                self.client.write_gatt_char.side_effect = lambda *a, **k: self.reply(response)
                with self.assertRaises(login.CheckError):
                    await self.attempt()
                self.client.write_gatt_char.assert_awaited_once()
                self.assertFalse(self.client.is_connected)

    async def test_write_error_still_requires_positive_indication(self):
        def error_after_reply(*args, **kwargs):
            self.write(*args, **kwargs)
            raise BleakError("backend detail")

        self.client.write_gatt_char.side_effect = error_after_reply
        await self.attempt()
        self.assertEqual(self.client.write_gatt_char.await_count, 2)

    async def test_silence_never_counts_as_success(self):
        self.client.write_gatt_char.side_effect = BleakError("backend detail")
        with self.assertRaises(TimeoutError):
            await asyncio.wait_for(self.attempt(), 0.1)
        self.client.write_gatt_char.assert_awaited_once()
        self.client.disconnect.assert_awaited_once()

    async def test_bad_challenge_or_frame_never_sent(self):
        self.client.read_gatt_char.return_value = b""
        with self.assertRaises(login.CheckError):
            await self.attempt()
        self.client.is_connected = True
        self.client.read_gatt_char.return_value = bytes(16)
        self.provider.login_frames.return_value = self.frames[::-1]
        with self.assertRaises(login.CheckError):
            await self.attempt()
        self.client.write_gatt_char.assert_not_called()

    async def test_disconnect_failure_never_reports_success(self):
        self.client.disconnect.side_effect = BleakError("private")
        with self.assertRaisesRegex(login.CheckError, "Disconnection not confirmed") as caught:
            await self.attempt()
        self.assertNotIn("private", str(caught.exception))

    async def test_cancel_during_disconnect_waits_for_confirmation(self):
        started = asyncio.Event()
        finish = asyncio.Event()

        async def disconnect():
            started.set()
            await finish.wait()
            self.disconnect()

        self.client.disconnect.side_effect = disconnect
        task = asyncio.create_task(self.attempt())
        await asyncio.wait_for(started.wait(), 1)
        task.cancel()
        await asyncio.sleep(0)
        self.assertFalse(task.done())
        finish.set()
        with self.assertRaises(asyncio.CancelledError):
            await task
        self.assertFalse(self.client.is_connected)
        self.client.disconnect.assert_awaited_once()

    async def test_connection_error_names_stage_without_backend_details(self):
        self.client.connect.side_effect = BleakError("private")
        with self.assertRaisesRegex(login.CheckError, "connecting to the bike") as caught:
            await self.attempt()
        self.assertNotIn("private", str(caught.exception))
        self.client.disconnect.assert_awaited_once()
        self.client.write_gatt_char.assert_not_called()

    async def test_invalid_input_never_opens_bluetooth(self):
        self.credential = "invalid"
        with self.assertRaises(login.CheckError):
            await self.attempt()
        self.factory.assert_not_called()

    async def test_link_loss_after_first_reply_stops_login(self):
        def drop(*args, **kwargs):
            self.write(*args, **kwargs)
            self.disconnect()

        self.client.write_gatt_char.side_effect = drop
        with self.assertRaises(login.CheckError):
            await self.attempt()
        self.client.write_gatt_char.assert_awaited_once()
        self.client.disconnect.assert_awaited_once()

    async def test_extra_verdict_cannot_authenticate_a_later_step(self):
        def extra(*args, **kwargs):
            self.write(*args, **kwargs)
            self.reply(bytes([2, 1]))

        self.client.write_gatt_char.side_effect = extra
        with self.assertRaises(login.CheckError):
            await self.attempt()
        self.client.write_gatt_char.assert_awaited_once()

    async def test_discovery_errors_are_distinct_and_private(self):
        with (
            patch.object(login, "load_provider", return_value=self.provider),
            patch.object(login, "ask_owner") as prompt,
            patch.object(login, "scan") as scan,
            patch("sys.stdout", new_callable=StringIO) as output,
        ):
            scan.return_value = []
            with self.assertRaisesRegex(login.CheckError, "No Shimano bike found"):
                await login.main()
            self.assertEqual(scan.await_count, 12)
            for name in (None, "", "  "):
                scan.return_value = [SimpleNamespace(name=name)]
                with self.assertRaisesRegex(login.CheckError, "no name"):
                    await login.main()
            scan.return_value = [self.choice, self.choice]
            with self.assertRaisesRegex(login.CheckError, "Multiple Shimano bikes"):
                await login.main()
            scan.side_effect = login.LinkError(self.choice.name)
            with self.assertRaisesRegex(login.CheckError, "Scan failed") as error:
                await login.main()
            self.assertNotIn(self.choice.name, str(error.exception) + output.getvalue())
            prompt.assert_not_called()
            self.factory.assert_not_called()

    async def test_cancel_or_ambiguous_choice_does_not_connect(self):
        with patch.object(login, "load_provider", return_value=self.provider), \
             patch.object(login, "ask_owner", return_value=None) as prompt, \
             patch.object(login, "scan", side_effect=[[self.choice, self.choice], [self.choice]]):
            for _ in range(2):
                with self.assertRaises(login.CheckError):
                    await login.main()
            prompt.assert_called_once()
            self.factory.assert_not_called()

    async def test_invalid_comparison_stops_before_scan(self):
        with tempfile.TemporaryDirectory() as temp, patch.object(login, "scan") as scan:
            path = Path(temp) / "reference.json"
            for data in ("{}", "invalid", " " * 16385):
                path.write_text(data)
                with self.assertRaisesRegex(login.CheckError, "four supported"):
                    await login.main(switches=True, compare=path)
            scan.assert_not_called()

    def test_compare_known_functions_only(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "reference.json"
            readings = {"Left X": "Front up", "Left Y": "Front down", "Right X": "Rear down", "Right Y": "Rear up"}
            path.write_text(json.dumps({
                "format": "ritzel-observation-v1", "source": "Cyclist 5.4.8", "readings": readings,
            }))
            expected = login.reference(path)
            self.assertEqual(expected, (2, 3, 5, 4))
        with patch("sys.stdout", new_callable=StringIO) as out:
            login.compare_switches(expected, ((2, 3), (5, 4)))
        self.assertIn("four live functions match", out.getvalue())
        with self.assertRaisesRegex(login.CheckError, "Right X differs"):
            login.compare_switches(expected, ((2, 3), (4, 5)))
        with self.assertRaisesRegex(login.CheckError, "Unknown"):
            login.compare_switches(expected, ((2, 3), (5, 31)))

    def test_wireless_values_match_cyclist_picker(self):
        self.assertEqual(login.FUNCTIONS, {
            2: "Front up", 3: "Front down", 4: "Rear up", 5: "Rear down", 9: "RD function", 15: "Front next",
            20: "D-FLY 1", 21: "D-FLY 2", 22: "D-FLY 3", 23: "D-FLY 4",
        })
        with tempfile.TemporaryDirectory() as temp:
            path = login.save_paddles(Path(temp), ((15, 3), (5, 4)))
            record = json.loads(path.read_text())
            self.assertEqual(record["readings"]["Left X"], "Front next")
            record["source"] = "Cyclist 5.4.8"
            path.write_text(json.dumps(record))
            self.assertEqual(login.reference(path), (15, 3, 5, 4))
