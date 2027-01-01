"""Apply one verified left X edit through Cyclist on the owner's stationary bike."""

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import subprocess
import sys
import xml.etree.ElementTree as ET

from tools import cyclist as c

VERSIONS = {
    "RD-R7150": "4.4.0", "FD-R7150": "4.2.0", "BT-DN300": "4.2.0",
    "ST-R7170-L": "4.3.0", "ST-R7170-R": "4.3.0",
}
ORIGINAL = {"Left X": "Front up", "Left Y": "Front down", "Right X": "Rear down", "Right Y": "Rear up"}
CHANGED = ORIGINAL | {"Left X": "Front next"}
LABELS = {"Front up": "Front shift up", "Front next": "Front Shift Next"}


def check_backup(path):
    with path.open("rb") as file:
        data = file.read(16385)
    c.require(len(data) <= 16384)
    validator = Path(__file__).with_name("left_x_backup.mjs")
    result = subprocess.run(["node", str(validator)], input=data, capture_output=True, timeout=10, check=True)
    backup = json.loads(result.stdout)
    c.require(all(backup.get(k) == v for k, v in (VERSIONS | ORIGINAL).items()))


def read_current():
    input("On a fresh Cyclist connection, load both levers under Switch. Press Enter to read. ")
    buttons = c.switches(c.screen())
    input("Open Update without starting an update. Press Enter to check all five versions. ")
    versions = c.firmware(c.screen())
    c.require(versions == VERSIONS)
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    path = c.save(Path("data"), versions | buttons, stamp[:10], captured_at=stamp)
    c.require(json.loads(path.read_text())["readings"] == versions | buttons)
    print("Saved", path)
    return buttons


def pending(root, expected):
    c.require(len(c.nodes(root, "text_switch_title")) == 2)
    c.require(c.switch_values(root) == expected)
    button = c.one(c.nodes(root, "button_apply"))
    c.require(button.get("enabled") == "true" and c.text(button) == "APPLY")
    left, top, right, bottom = c.bounds(button)
    c.require(0 <= left < right and 0 <= top < bottom)
    return str((left + right) // 2), str((top + bottom) // 2)


def run(backup, action):
    c.require(action in ("change", "restore"))
    check_backup(backup)
    # Pin all screen reads and the single tap to the selected phone.
    device = c.adb("get-serialno").decode().strip()
    c.require(device and device != "unknown")
    os.environ["ANDROID_SERIAL"] = device
    c.require(c.adb("shell", "getprop", "ro.product.model").strip() == b"Pixel 9 Pro")
    before, target = (ORIGINAL, CHANGED) if action == "change" else (CHANGED, ORIGINAL)
    print("Use the same bike as the backup, stationary on a stand. Shifting pauses during setup.")
    current = read_current()
    if current != before:
        sys.exit("Unexpected starting assignments. No tap sent. Check both levers in Cyclist.")
    old, new = LABELS[current["Left X"]], LABELS[target["Left X"]]
    print(f"Left X · {old} → {new}. Keep the other three buttons unchanged.")
    input(f"Return to Switch. Select {new} on left X only. Leave Y unchecked. Press Enter before Apply. ")
    point = pending(c.screen(), target)
    if input("Type APPLY to tap Apply once on this bike > ") != "APPLY":
        sys.exit("Cancelled. Discard the pending edit in Cyclist.")
    c.require(pending(c.screen(), target) == point)
    focus = c.adb("shell", "dumpsys", "window").decode(errors="replace")
    c.require(any("mCurrentFocus=" in line and c.PACKAGE + "/" in line for line in focus.splitlines()))
    c.adb("shell", "input", "tap", *point)
    print("Hold a left paddle when Cyclist asks. Wait for completion, disconnect and reconnect.")
    after = read_current()
    for key in before:
        print(f"{key} · {before[key]} → {after[key]} (expected {target[key]})")
    if after != target:
        sys.exit(f"Readback differs. Before this attempt left X was {old}. Check all fields before recovery.")
    print("All four assignments match the requested result.")
    if action == "change":
        print("To undo, disconnect and run the restore action with the original backup.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("change", "restore"))
    parser.add_argument("backup", type=Path)
    args = parser.parse_args()
    try:
        run(args.backup, args.action)
    except (OSError, EOFError, ValueError, ET.ParseError, subprocess.SubprocessError, KeyboardInterrupt):
        sys.exit("Stopped. No automatic retry. Reconnect and verify assignments if Apply may have been sent.")
    finally:
        print("Disconnect in Cyclist and verify normal shifting before riding.")
