"""Simulated extension sessions. Never scan or ask for a real passkey."""

from contextlib import ExitStack
from io import BytesIO
import json
import subprocess
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from tools.buttons import ORIGINAL
from tools import browser_host as host, browser_setup as setup, check_login as login


class BrowserTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        self.root = Path(stack.enter_context(tempfile.TemporaryDirectory()))
        stack.enter_context(patch("tools.switches.SetupCheck.make_link", return_value=None))
        provider = SimpleNamespace(PCE_RESPONSE="test")
        self.provider = stack.enter_context(patch.object(login, "load_provider", return_value=provider))
        self.scan = stack.enter_context(patch.object(login, "select_bike", AsyncMock(return_value=SimpleNamespace(name="test"))))
        self.owner = stack.enter_context(patch.object(login, "ask_owner", return_value="example"))
        self.check = stack.enter_context(patch.object(login, "check", AsyncMock()))
        self.prompts = []

    async def perform(self, action, connected=lambda: True, **extra):
        return await host.run(dict(action=action, **extra), lambda **p: self.prompts.append(p), connected)

    def test_frames(self):
        stream = BytesIO()
        host.send(stream, {"action": "login"})
        data = stream.getvalue()
        self.assertEqual(host.receive(BytesIO(data)), {"action": "login"})
        for bad in (data[:-1], host.SIZE.pack(32769), host.SIZE.pack(2) + b"[]"):
            with self.assertRaises(ValueError):
                host.receive(BytesIO(bad))
        prompts = host.Prompts(lambda **p: self.prompts.append(p))
        prompts.write("Unknown device name")
        prompts.write("Ready. Press one left paddle briefly and release.")
        self.assertEqual(len(self.prompts), 1)

    async def test_invalid_requests_never_scan(self):
        for action, extra in [("raw", {}), ("units", {"data": "12"}), ("change", {}),
                              ("restore", {"backup": {}}), ("login", {"passkey": "example"})]:
            with self.assertRaises((ValueError, subprocess.CalledProcessError)):
                await self.perform(action, **extra)
        self.scan.assert_not_called()
        self.provider.assert_not_called()

    async def test_cancel_and_tab_loss(self):
        self.owner.return_value = None
        self.assertTrue((await self.perform("login"))["cancelled"])
        self.assertTrue((await self.perform("units", lambda: False))["error"])
        self.check.assert_not_called()

    async def test_one_login(self):
        self.assertEqual(await self.perform("login"), {"login": True})
        self.check.assert_awaited_once()
        self.assertIsNone(self.check.call_args.kwargs["switches"])

    async def test_search_and_export(self):
        async def read(reader, side, slot):
            reader.frames = [b"", bytes([0x33, 0x41, 0x18, 1, 226, 3])]
            return 2, 3

        async def check(*args, switches):
            await switches.read_side("left", 1)
            return (2, 3), (5, 4)

        self.check.side_effect = check
        save = login.save_paddles
        with patch.object(login.LeverCheck, "read_side", read), patch.object(
            login, "save_paddles", side_effect=lambda _, result: save(self.root, result)
        ):
            result = await self.perform("levers")
        self.assertIn("left Y", self.prompts[0]["prompt"])
        self.assertEqual(result["record"]["readings"]["Left Y"], "Front down")

    async def test_write_and_readback_mismatch(self):
        self.check.return_value = ((2, 3), (5, 4))
        with patch("tools.buttons.backup_values", return_value=ORIGINAL) as validate:
            result = await self.perform("change", backup={})
        validate.assert_called_once()
        self.assertFalse(result["matched"])
        self.assertEqual(result["before"], result["readback"])
        self.assertIn("Left X", self.owner.call_args.kwargs["assignment"])
        self.check.assert_awaited_once()

    async def test_matching_left_cannot_hide_a_right_side_change(self):
        self.check.return_value = ((15, 3), (5, 9))
        with patch("tools.buttons.backup_values", return_value=ORIGINAL):
            result = await self.perform("change", backup={})
        self.assertFalse(result["matched"])
        self.assertEqual(len(result["readback"]), 4)
        self.assertEqual(result["readback"][-1], login.LABELS[9])
        self.check.assert_awaited_once()

    def test_only_one_owner_session(self):
        from tools.session_lock import owner_session
        with patch("tools.session_lock.Path", return_value=self.root / "tools" / "session_lock.py"):
            with owner_session():
                with self.assertRaises(SystemExit), owner_session():
                    self.fail("overlapping session")
            with owner_session():
                pass

    async def test_closed_tab_stops_before_request(self):
        async def check(*args, switches):
            await switches._apply_once((2, 3))

        self.check.side_effect = check
        with patch("tools.buttons.backup_values", return_value=ORIGINAL), self.assertRaisesRegex(login.CheckError, "Tab closed"):
            await self.perform("restore", iter([True, True, False]).__next__, backup={})

    def test_extension_is_local_and_registration_scoped(self):
        out = self.root / "extension"
        setup.build(out)
        manifest = json.loads((out / "manifest.json").read_text())
        self.assertEqual(manifest["permissions"], ["nativeMessaging"])
        self.assertNotIn("host_permissions", manifest)
        self.assertIn("connect-src 'none'", manifest["content_security_policy"]["extension_pages"])
        hosts = self.root / "hosts"
        with patch("shutil.which", return_value="/usr/local/bin/node"):
            with self.assertRaises(ValueError):
                setup.register("*", hosts, self.root)
            setup.register("a" * 32, hosts, self.root)
            config = json.loads(next(hosts.iterdir()).read_text())
            self.assertEqual(config["allowed_origins"], ["chrome-extension://" + "a" * 32 + "/"])
            with self.assertRaises(ValueError):
                setup.register("b" * 32, hosts, self.root)

    def test_native_messaging_rejects_unknown_requests_in_a_worker(self):
        import sys
        stream = BytesIO()
        host.send(stream, {"action": "unsupported"})
        result = subprocess.run([sys.executable, "-m", "tools.browser_host"], timeout=10,
                                input=stream.getvalue(), capture_output=True, check=True)
        replies = BytesIO(result.stdout)
        self.assertEqual(host.receive(replies), {"error": True})
        self.assertIsNone(host.receive(replies))
        self.assertEqual(result.stderr, b"")
