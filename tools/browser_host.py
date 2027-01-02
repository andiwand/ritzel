"""One local Chrome request per process. Only fixed prompts and validated readings leave the worker."""

import asyncio
import contextlib
from datetime import datetime, timezone
import fcntl
import json
import logging
from pathlib import Path
import select
import struct
import subprocess
import sys

ACTIONS = ("login", "settings", "units", "levers", "change", "restore")
WRITES = ("change", "restore")
SIZE = struct.Struct("=I")


def receive(stream):
    header = stream.read(SIZE.size)
    if not header:
        return None
    size, = SIZE.unpack(header)
    if not 0 < size <= 32768:
        raise ValueError
    raw = stream.read(size)
    if len(raw) != size:
        raise ValueError
    value = json.loads(raw)
    if not isinstance(value, dict):
        raise ValueError
    return value


def send(stream, message):
    data = json.dumps(message).encode()
    stream.write(SIZE.pack(len(data)) + data)
    stream.flush()


def validate(request):
    action = request["action"]
    keys = {"action", "backup"} if action in WRITES else {"action"}
    if action not in ACTIONS or request.keys() != keys:
        raise ValueError
    if action in WRITES:
        from tools.buttons import ORIGINAL, backup_values
        data = json.dumps(request["backup"], ensure_ascii=False).encode()
        backup = backup_values(data)
        if any(backup[key] != value for key, value in ORIGINAL.items()):
            raise ValueError
    return action


async def run(request, report, connected):
    action = validate(request)
    from tools import check_login as login
    from tools.native_buttons import NativeButtons

    class Search(login.LeverCheck):
        async def read_side(self, side, slot):
            values = await super().read_side(side, slot)
            index = 0 if self.frames[1][4] < 32 else 1
            report(prompt=f"Detected {side} {'XY'[index]} · {login.LABELS[values[index]]} · Firmware 4.3.0")
            return values

    class Change(NativeButtons):
        async def _apply_once(self, current):
            if not connected():
                raise login.CheckError("Tab closed.")
            await super()._apply_once(current)

    provider = login.load_provider()
    readers = {"settings": login.SettingsCheck, "units": login.RearSettingsCheck, "levers": Search}
    reader = readers[action](provider) if action in readers else None
    if action in WRITES:
        reader = Change(provider, action)
    choice = await login.select_bike()
    if not connected():
        return dict(error=True)
    key = login.ask_owner(choice.name, switches=action == "levers", save_switches=action == "levers",
                          settings=action == "settings", units=action == "units",
                          assignment=reader.description if action in WRITES else None)
    if key is None or not connected():
        return dict(cancelled=True)
    result = await login.check(choice, provider, key, switches=reader)
    if action in WRITES:
        def labels(pair):
            return [login.LABELS.get(value, "Unknown") for value in pair]
        return dict(before=labels(reader.before[0]), readback=labels(result), matched=result == reader.target[0])
    if action == "login":
        return dict(login=True)
    if action == "levers":
        path = login.save_paddles(Path("data"), result)
    else:
        source = "Di2 unit replies" if action == "units" else "Di2 settings"
        stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        path = login.save(Path("data"), result, stamp[:10], captured_at=stamp, source=source)
    return dict(record=json.loads(path.read_text()))


class Prompts:
    allowed = {
        "One bike found. Confirm its name in the Mac dialog.",
        "Ready. Press one left paddle briefly and release.",
        "Ready. Press one right paddle briefly and release.",
        "Request sent. Hold one left paddle for one second, then release.",
        "Settings echo matched. Checking the left lever again.",
    }

    def __init__(self, report):
        self.report = report

    def write(self, text):
        if text in self.allowed:
            self.report(prompt=text)
        return len(text)

    def flush(self):
        pass


def worker():
    logging.disable(logging.CRITICAL)
    output = sys.stdout.buffer

    def report(**message):
        with contextlib.suppress(BrokenPipeError):
            send(output, message)

    def connected():
        return not select.select([sys.stdin.buffer], [], [], 0)[0]

    try:
        request = receive(sys.stdin.buffer)
        Path("data").mkdir(mode=0o700, exist_ok=True)
        with open("data/browser.lock", "a") as lock, contextlib.redirect_stdout(Prompts(report)):
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            result = asyncio.run(run(request, report, connected))
        report(**result)
    except Exception:
        report(error=True)


def bridge():
    request = receive(sys.stdin.buffer)
    # Chrome may kill the host on tab close. Let setup finish its exit and disconnect independently.
    with subprocess.Popen([sys.executable, "-m", "tools.browser_host", "--worker"],
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          start_new_session=True) as child:
        send(child.stdin, request)
        while message := receive(child.stdout):
            send(sys.stdout.buffer, message)


if __name__ == "__main__":
    try:
        worker() if sys.argv[1:] == ["--worker"] else bridge()
    except Exception:
        sys.exit(1)
