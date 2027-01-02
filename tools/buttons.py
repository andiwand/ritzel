"""Apply or restore one ST-R7170 assignment through Cyclist on the owner's stationary bike."""

import argparse
from datetime import datetime, timezone
import json
import os
import re
from pathlib import Path
import subprocess
import sys
import xml.etree.ElementTree as ET

from tools import cyclist as c
from tools.session_lock import owner_session

VERSIONS = {
    "RD-R7150": "4.4.0", "FD-R7150": "4.2.0", "BT-DN300": "4.2.0",
    "ST-R7170-L": "4.3.0", "ST-R7170-R": "4.3.0",
}
ORIGINAL = {"Left X": "Front up", "Left Y": "Front down", "Right X": "Rear down", "Right Y": "Rear up"}
LABELS = c.SWITCH_LABELS


def button_backup(path):
    with path.open("rb") as file:
        data = file.read(16385)
    return {key: value for key, value in backup_values(data).items() if key in ORIGINAL}


def backup_values(data):
    c.require(len(data) <= 16384)
    validator = Path(__file__).with_name("buttons_backup.mjs")
    result = subprocess.run(["node", str(validator)], input=data, capture_output=True, timeout=10, check=True)
    backup = json.loads(result.stdout)
    c.require(all(backup.get(k) == v for k, v in VERSIONS.items()))
    c.require(all(backup.get(k) in LABELS for k in ORIGINAL))
    return backup


def check_backup(path):
    # The direct Mac trial is restricted to the original four functions.
    c.require(button_backup(path) == ORIGINAL)


def read_current():
    input("On a fresh Cyclist connection, load both levers under Switch. Press Enter to read. ")
    root = c.screen()
    c.require(len(c.nodes(root, "text_switch_title")) == 2)
    buttons = c.switches(root)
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


def check_version():
    package = c.adb("shell", "dumpsys", "package", c.PACKAGE).decode(errors="replace")
    versions = re.findall(r"^\s*versionName=(\S+)", package, re.MULTILINE)
    c.require(versions == ["5.4.8"])


def check_focus():
    focus = c.adb("shell", "dumpsys", "window").decode(errors="replace")
    windows = [line for line in focus.splitlines() if "mCurrentFocus=" in line]
    c.require(len(windows) == 1 and re.search(r"\s" + re.escape(c.PACKAGE) + "/", windows[0]))


def run(backup, action, button, function, *, original_only=False):
    c.require(action in ("change", "restore") and button in ORIGINAL and function in LABELS)
    original = button_backup(backup)
    if original_only:
        c.require(original == ORIGINAL)
    c.require(original[button] != function)
    changed = original | {button: function}
    before, target = (original, changed) if action == "change" else (changed, original)
    side, key = button.split()
    other = "Y" if key == "X" else "X"
    old, new = LABELS[before[button]], LABELS[target[button]]
    # Pin all screen reads and the single tap to the selected phone.
    device = c.adb("get-serialno").decode().strip()
    c.require(device and device != "unknown")
    os.environ["ANDROID_SERIAL"] = device
    c.require(c.adb("shell", "getprop", "ro.product.model").strip() == b"Pixel 9 Pro")
    check_version()
    print("Use the same bike as the backup, stationary on a stand. Shifting pauses during setup.")
    current = read_current()
    if current != before:
        sys.exit("Unexpected starting assignments. No tap sent. Check both levers in Cyclist.")
    print(f"{button} · {old} → {new}. Keep the other three buttons unchanged.")
    if before[button] not in target.values():
        print(f"No other paddle will have {old}. Verify the resulting controls before proceeding.")
    input(f"Select {new} on {button} only. Leave opposite assignment to {other} off. Press Enter before Apply. ")
    point = pending(c.screen(), target)
    if input("Type APPLY to tap Apply once on this bike > ") != "APPLY":
        sys.exit("Cancelled. Discard the pending edit in Cyclist.")
    check_version()
    c.require(pending(c.screen(), target) == point)
    check_focus()
    c.adb("shell", "input", "tap", *point)
    print(f"Hold a {side.lower()} paddle when Cyclist asks. Wait for completion, disconnect and reconnect.")
    after = read_current()
    for name in before:
        print(f"{name} · {before[name]} → {after[name]} (expected {target[name]})")
    if after != target:
        sys.exit(f"Readback differs. Before this attempt {button} was {old}. Check all fields before recovery.")
    print("All four assignments match the requested result.")
    if action == "change":
        print(f"To undo, run restore with the same backup, button and function. Original {button}: {old}.")


def main(*, left_x=False):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("change", "restore"))
    parser.add_argument("backup", type=Path)
    if left_x:
        parser.set_defaults(button="Left X", function="Front next")
    else:
        parser.add_argument("button", choices=ORIGINAL)
        parser.add_argument("function", choices=LABELS, help="The changed function, also when restoring")
    args = parser.parse_args()
    try:
        with owner_session():
            run(args.backup, args.action, args.button, args.function, original_only=left_x)
    except (OSError, EOFError, ValueError, ET.ParseError, subprocess.SubprocessError, KeyboardInterrupt):
        sys.exit("Stopped. No automatic retry. Reconnect and verify assignments if Apply may have been sent.")
    finally:
        print("Disconnect in Cyclist and verify normal shifting before riding.")


if __name__ == "__main__":
    main()
