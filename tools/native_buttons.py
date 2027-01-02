"""Change or restore one ST-R7170 assignment on the tested pairing."""

import argparse
import asyncio
from contextlib import nullcontext
import json
import logging
from pathlib import Path
import subprocess
import sys
import tempfile

from ritzel_di2 import read_lever
from ritzel_di2._native import SwitchTrial

from tools import check_login as login
from tools.buttons import check_backup
from tools.switch_log import switch_events
from tools.switches import CheckError, LeverCheck
from tools.session_lock import owner_session

ORIGINAL = ((2, 3), (5, 4))
SLOTS = (1, 0)
LEFT_X_REQUESTS = (bytes.fromhex("0013412001011121ff4000"), bytes.fromhex("0013412001011101ff0000"))


def recorded_requests(path, side, changed, *, snoop=False):
    """Match both lever reads and the exact change and undo. Never send file bytes."""
    try:
        with path.open("rb") as file:
            if snoop:
                records = switch_events(file)
            else:
                data = file.read(16385)
                if len(data) > 16384:
                    raise ValueError
                records = json.loads(data)
        if not isinstance(records, list) or not 16 <= len(records) <= 64 or len(records) % 4:
            raise ValueError
        frames = []
        last = -1
        for index, row in enumerate(records):
            kind = ("request", "paddles", "version", "paddles")[index % 4]
            if (set(row) != {"us", "kind", "value"} or row["kind"] != kind or
                    type(row["us"]) is not int or row["us"] <= last):
                raise ValueError
            last = row["us"]
            frames.append(bytes.fromhex(row["value"]))
        seen = set()
        for i in range(0, len(frames) - 8, 4):
            slot = frames[i][4]
            if slot not in SLOTS or read_lever(slot, tuple(frames[i:i + 4])) != ORIGINAL[SLOTS.index(slot)]:
                raise ValueError
            seen.add(slot)
        if seen != set(SLOTS):
            raise ValueError
        for start, end, events in ((ORIGINAL, changed, frames[-8:-4]), (changed, ORIGINAL, frames[-4:])):
            trial = SwitchTrial(SLOTS[side], *start[side], *end[side])
            for event in events:
                matched = trial.observe(event)
            if not matched:
                raise ValueError
        if snoop:
            # Nothing from the input reaches disk until every byte matches the model.
            directory = Path("data")
            directory.mkdir(mode=0o700, parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile("w", dir=directory, prefix="switches-", suffix=".json",
                                             delete=False, encoding="utf-8") as output:
                json.dump(records, output)
            print("Verified switch recording saved in", output.name)
        return frames[-8], frames[-4]
    except (ValueError, KeyError, TypeError, IndexError, OSError, RecursionError):
        raise CheckError("Cannot verify both reads, the requested change and its undo. No connection made.") from None


def assignment(button, function, recording, *, snoop=False):
    codes = {label: code for code, label in login.FUNCTIONS.items()}
    if button not in login.PADDLES or function not in codes:
        raise CheckError("Unsupported change.")
    side, index = divmod(login.PADDLES.index(button), 2)
    edited = [list(lever) for lever in ORIGINAL]
    edited[side][index] = codes[function]
    changed = tuple(tuple(lever) for lever in edited)
    if changed == ORIGINAL:
        raise CheckError("The chosen function already matches the backup.")
    if recording is not None:
        requests = recorded_requests(recording, side, changed, snoop=snoop)
    elif (button, function) == ("Left X", "Front next"):
        requests = LEFT_X_REQUESTS
    else:
        raise CheckError("Verify the change and undo through Cyclist first. A recording is required.")
    for start, end, recorded in ((ORIGINAL, changed, requests[0]), (changed, ORIGINAL, requests[1])):
        if SwitchTrial(SLOTS[side], *start[side], *end[side]).request() != recorded:
            raise CheckError("Unexpected recorded request. No connection made.")
    return side, index, changed, requests


class NativeButtons(LeverCheck):
    def __init__(self, provider, action, button="Left X", function="Front next", recording=None):
        super().__init__(provider)
        if action not in ("change", "restore"):
            raise CheckError("Unsupported action.")
        self.button = button
        self.side, self.index, changed, requests = assignment(button, function, recording)
        self.name = ("left", "right")[self.side]
        self.restore = action == "restore"
        self.before, self.target = (changed, ORIGINAL) if self.restore else (ORIGINAL, changed)
        self.observed = requests[1 if self.restore else 0]
        self.attempted = False

    @property
    def description(self):
        old = login.LABELS[self.before[self.side][self.index]]
        new = login.LABELS[self.target[self.side][self.index]]
        return f"{self.button} · {old} → {new}"

    def is_hold(self, press, data):
        if super().is_hold(press, data):
            return True
        # Allow the new assignment on a hold only after the settings echo.
        if len(self.frames) != 3 or len(self.frames[0]) != 11 or self.frames[2][:3] != b"\x33\x41\x22":
            return False
        updated = bytearray(press)
        offset = 4 + self.index
        updated[offset] = (press[offset] & 0xE0) | self.target[self.side][self.index]
        return super().is_hold(updated, data)

    async def collect(self):
        if self.attempted or self.slots != SLOTS or not self.version_seen:
            raise CheckError("Cannot confirm the tested pairing and setup version. No change sent.")
        current = await super().collect()
        if current != self.before:
            raise CheckError("Unexpected starting functions. No change sent.")
        path = login.save_paddles(Path("data"), current)
        if login.reference(path, live=True) != (*current[0], *current[1]):
            raise CheckError("Could not verify the saved functions. No change sent.")
        print("Original functions saved and reopened:", path, flush=True)
        print(self.description, flush=True)
        await self._apply_once(current[self.side])
        print("Settings echo matched. Checking both levers again.", flush=True)
        return await super().collect()

    async def _apply_once(self, current):
        if self.attempted or self.error or self.lost or not self.client.is_connected:
            raise CheckError("Stopped before the change.")
        self.slot = self.slots[self.side]
        trial = SwitchTrial(self.slot, *current, *self.target[self.side])
        request = trial.request()
        if request != self.observed:
            raise CheckError("Unexpected request. No change sent.")
        trial.observe(request)
        self.frames = [request]
        self.finished.clear()
        self.listening = True
        self.attempted = True
        try:
            await asyncio.wait_for(self.client.write_gatt_char(self.provider.PCE_COMMAND, request, response=True), 5)
            print(f"Request sent. Hold one {self.name} paddle for one second, then release.", flush=True)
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


async def main(action, backup, button="Left X", function="Front next", recording=None, snoop=None):
    check_backup(backup)
    if snoop is not None and (action != "verify" or recording is not None):
        raise CheckError("Raw logs are only accepted for offline verification.")
    if action == "verify":
        assignment(button, function, snoop if snoop is not None else recording, snoop=snoop is not None)
        print("Backup and both request directions match. No connection made.")
        return
    provider = login.load_provider()
    reader = NativeButtons(provider, action, button, function, recording)
    choice = await login.select_bike()
    key = login.ask_owner(choice.name, assignment=reader.description)
    if key is None:
        raise CheckError("Cancelled before connecting.")
    try:
        actual = await login.check(choice, provider, key, switches=reader)
        print("Disconnected.")
        before = (*reader.before[0], *reader.before[1])
        after = (*actual[0], *actual[1])
        for name, old, new in zip(login.PADDLES, before, after, strict=True):
            print(f"{name} · {login.LABELS[old]} → {login.LABELS.get(new, 'Unknown')}")
        if actual != reader.target:
            raise CheckError("Readback mismatch.")
    except (Exception, asyncio.CancelledError, KeyboardInterrupt):
        if reader.attempted:
            print("Change uncertain. No retry. Reconnect in Cyclist and read both levers.")
            x, y = reader.before[reader.side]
            print(f"Previous {reader.name} X: {login.LABELS[x]} · Y: {login.LABELS[y]}")
        raise
    print("Readback matches. Reconnect and verify persistence before any other change.")
    if not reader.restore:
        previous = login.LABELS[reader.before[reader.side][reader.index]]
        print(f"To undo, run restore with the same arguments or choose {previous} for {button} in Cyclist.")


def cli(*, left_x=False):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("verify", "change", "restore"))
    parser.add_argument("backup", type=Path)
    if left_x:
        parser.set_defaults(button="Left X", function="Front next", recording=None)
    else:
        parser.add_argument("button", choices=login.PADDLES)
        parser.add_argument("function", choices=login.FUNCTIONS.values(), help="Changed function, also for restore")
        source = parser.add_mutually_exclusive_group()
        source.add_argument("--recording", type=Path, help="Local Cyclist reads, change and undo")
        source.add_argument("--snoop", type=Path, help="Offline verify only. Filter one Android switch trial")
    args = parser.parse_args()
    logging.disable(logging.CRITICAL)
    try:
        with nullcontext() if args.action == "verify" else owner_session():
            asyncio.run(main(**vars(args)))
    except CheckError as error:
        sys.exit(str(error))
    except (KeyboardInterrupt, asyncio.CancelledError, TimeoutError):
        sys.exit("Interrupted. No retry.")
    except (ValueError, OSError, subprocess.SubprocessError):
        sys.exit("Check the backup, Node installation and local files. No retry.")
    except Exception:
        sys.exit("Check Bluetooth and pairing. No retry.")
    finally:
        if args.action != "verify":
            print("Check normal shifting before riding.")


if __name__ == "__main__":
    cli()
