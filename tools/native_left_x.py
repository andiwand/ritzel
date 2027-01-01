"""One owner-confirmed ST-R7170-L change or restore on the tested pairing."""

import argparse
import asyncio
import logging
from pathlib import Path
import subprocess
import sys

from ritzel_di2._native import LeftXTrial

from tools import check_login as login
from tools.left_x import check_backup
from tools.switches import CheckError, LeverCheck

UP = ((2, 3), (5, 4))
NEXT = ((15, 3), (5, 4))


class NativeLeftX(LeverCheck):
    def __init__(self, provider, action):
        super().__init__(provider)
        if action not in ("change", "restore"):
            raise CheckError("Unsupported change.")
        self.restore = action == "restore"
        self.before, self.target = (NEXT, UP) if self.restore else (UP, NEXT)
        self.attempted = False

    def is_hold(self, press, data):
        if super().is_hold(press, data):
            return True
        # Allow the new assignment on a hold only after the settings echo.
        if len(self.frames) != 3 or len(self.frames[0]) != 11 or self.frames[2][:3] != b"\x33\x41\x22":
            return False
        updated = bytearray(press)
        updated[4] = (press[4] & 0xE0) | self.target[0][0]
        return super().is_hold(updated, data)

    async def collect(self):
        if self.attempted or self.slots != (1, 0) or not self.version_seen:
            raise CheckError("Cannot confirm the tested pairing and setup version. No change sent.")
        current = await super().collect()
        if current != self.before:
            raise CheckError("Unexpected starting functions. No change sent.")
        path = login.save_paddles(Path("data"), current)
        if login.reference(path, live=True) != (*current[0], *current[1]):
            raise CheckError("Could not verify the saved functions. No change sent.")
        print("Original functions saved and reopened:", path, flush=True)
        print("Left X", login.LABELS[current[0][0]], "→", login.LABELS[self.target[0][0]], flush=True)
        await self._apply_once(current[0])
        print("Settings echo matched. Checking the left lever again.", flush=True)
        return await self.read_side("left", 1)

    async def _apply_once(self, left):
        if self.attempted or self.error or self.lost or not self.client.is_connected:
            raise CheckError("Stopped before the change.")
        trial = LeftXTrial(self.slots[0], *left, self.restore)
        request = trial.request()
        # Only the two complete characteristic values captured on this pairing.
        observed = "0013412001011101ff0000" if self.restore else "0013412001011121ff4000"
        if request != bytes.fromhex(observed):
            raise CheckError("Unexpected request. No change sent.")
        trial.observe(request)
        self.slot = self.slots[0]
        self.frames = [request]
        self.finished.clear()
        self.listening = True
        self.attempted = True
        try:
            await asyncio.wait_for(self.client.write_gatt_char(self.provider.PCE_COMMAND, request, response=True), 5)
            print("Request sent. Hold one left paddle for one second, then release.", flush=True)
            await asyncio.wait_for(self.finished.wait(), timeout=90)
        finally:
            self.listening = False
        if self.error:
            raise self.error
        matched = False
        for stage, frame in zip(("press", "settings echo", "release"), self.frames[1:], strict=True):
            try:
                matched = trial.observe(frame)
            except ValueError:
                raise CheckError(f"Unverified {stage}. Check the saved values in Cyclist.") from None
        if not matched:
            raise CheckError("Unconfirmed switch reply.")


async def main(action, backup):
    check_backup(backup)
    provider = login.load_provider()
    reader = NativeLeftX(provider, action)
    choice = await login.select_bike()
    key = login.ask_owner(choice.name, left_x=login.LABELS[reader.target[0][0]])
    if key is None:
        raise CheckError("Cancelled before connecting.")
    try:
        actual = await login.check(choice, provider, key, switches=reader)
        print("Disconnected.")
        for button, old, new in zip("XY", reader.before[0], actual, strict=True):
            print(f"Left {button} · {login.LABELS[old]} → {login.LABELS.get(new, 'Unknown')}")
        if actual != reader.target[0]:
            raise CheckError("Readback mismatch.")
    except (Exception, asyncio.CancelledError, KeyboardInterrupt):
        if reader.attempted:
            print("Change uncertain. No retry. Reconnect in Cyclist and read both levers.")
            x, y = reader.before[0]
            print(f"Previous left X: {login.LABELS[x]} · Y: {login.LABELS[y]}")
        raise
    print("Readback matches. Reconnect and verify persistence before any other change.")
    if not reader.restore:
        print("To undo, use restore with the same backup or choose Front shift up in Cyclist.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("change", "restore"))
    parser.add_argument("backup", type=Path)
    args = parser.parse_args()
    logging.disable(logging.CRITICAL)
    try:
        asyncio.run(main(args.action, args.backup))
    except CheckError as error:
        sys.exit(str(error))
    except (KeyboardInterrupt, asyncio.CancelledError, TimeoutError):
        sys.exit("Interrupted. No retry.")
    except (ValueError, OSError, subprocess.SubprocessError):
        sys.exit("Check the backup, Node installation and local files. No retry.")
    except Exception:
        sys.exit("Check Bluetooth and pairing. No retry.")
    finally:
        print("Check normal shifting before riding.")
