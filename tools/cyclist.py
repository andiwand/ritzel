"""Save selected readings from the visible English Cyclist 5.4.8 screens."""

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET

PACKAGE = "com.shimano.etubeprojectmobile.droid.phone"
MODELS = {"RD-R7150", "FD-R7150", "ST-R7170-L", "ST-R7170-R", "BT-DN300"}
SWITCH_LABELS = {
    "Front up": "Front shift up", "Front down": "Front shift down", "Front next": "Front Shift Next",
    "Rear up": "Rear shift up", "Rear down": "Rear shift down", "RD function": "RD function",
    **{f"D-FLY {i}": f"D-FLY Ch. {i}" for i in range(1, 5)},
}
SWITCH_FUNCTIONS = {label.casefold(): name for name, label in SWITCH_LABELS.items()}


def require(condition):
    if not condition:
        raise ValueError("Unexpected or ambiguous Cyclist screen")


def one(nodes):
    items = list(nodes)
    require(len(items) == 1)
    return items[0]


def nodes(root, name):
    return root.findall(f".//node[@resource-id='{PACKAGE}:id/{name}']")


def text(node):
    return (node.get("text") or node.get("content-desc", "")).strip()


def value(root, name):
    return text(one(nodes(root, name)))


def bounds(node):
    numbers = re.findall(r"-?\d+", node.get("bounds", ""))
    require(len(numbers) == 4)
    return tuple(map(int, numbers))


def row_title(root, field):
    _, top, _, bottom = bounds(field)
    return text(one(n for n in nodes(root, "text_title")
                    if bounds(n)[1] <= (top + bottom) / 2 < bounds(n)[3]))


def connected(root):
    require(value(root, "text_state") == "Connected")
    require(value(root, "button_disconnect") == "DISCONNECT")


def firmware(root):
    connected(root)
    readings = {}
    for card in nodes(root, "layout_wrapper"):
        model = value(card, "text_unit_name")
        require(model in MODELS and model not in readings)
        version = value(card, "text_version")
        match = re.fullmatch(r"ver ([1-9]\d{0,2}\.\d{1,3}\.\d{1,3})(?: - Latest)?", version)
        readings[model] = match[1] if match else None
    require(readings.keys() == MODELS)
    return readings


def switches(root):
    require(one(nodes(root, "button_apply")).get("enabled") == "false")
    return switch_values(root)


def switch_values(root):
    require(value(root, "text_title") == "Switch")
    cards = one(nodes(root, "recycler"))
    readings = {}
    for model, side in (("ST-R7170-L", "Left"), ("ST-R7170-R", "Right")):
        card = one(card for card in cards if any(text(n) == model for n in nodes(card, "text_switch_title")))
        require(value(card, "text_switch_title") == model)
        buttons = one(nodes(card, "recycler_switch_button"))
        values = nodes(buttons, "text_value")
        # Cyclist 5.4.8 shows X above Y on both ST-R7170 levers.
        require(len(values) == 2 and bounds(values[0])[3] <= bounds(values[1])[1])
        for key, field in zip(("X", "Y"), values):
            function = text(field).casefold()
            require(function in SWITCH_FUNCTIONS)
            readings[f"{side} {key}"] = SWITCH_FUNCTIONS[function]
    return readings


def wireless(root):
    connected(root)
    card = one(card for card in nodes(root, "constraint_layout")
               if any(text(n) == "Wireless settings" for n in nodes(card, "text_label1")))
    require(value(card, "text_model_no") == "RD-R7150")
    mode = value(card, "text_setting1").replace("®", "")
    require(mode in {"ANT/Bluetooth LE", "ANT", "Bluetooth LE", "Off"})
    return {"Wireless": mode}


def multi(root):
    require(one(nodes(root, "button_apply")).get("enabled") == "false")
    switch = one(nodes(root, "switch_setting"))
    require(switch.get("checked") in {"true", "false"})
    if switch.get("checked") == "false":
        # A disabled form may hide the saved interval and limits.
        require(any(text(title) == "Gear-shifting interval" for title in nodes(root, "text_title")))
        return {"Multi-shift": "Off"}
    interval = one(nodes(root, "text_value"))
    require(row_title(root, interval) == "Gear-shifting interval")
    require(text(interval) in {"Very slow", "Slow", "Normal", "Fast", "Very fast"})
    limit = row_title(root, one(n for n in nodes(root, "check_box") if n.get("checked") == "true"))
    require(limit in {"No limit", "2 gears", "3 gears"})
    return {"Multi-shift": "On", "Interval": text(interval), "Limit": limit}


def teeth(root):
    require(value(one(nodes(root, "toolbar")), "text_title") == "Synchronized shift")
    selected = [value(card, "text_name") for card in nodes(root, "layout_wrapper")
                if one(nodes(card, "check_box")).get("checked") == "true"]
    require(len(selected) == 2 and selected[0] in {"50 - 34T", "52 - 36T", "46 - 36T"})
    require(selected[1] in {"11 - 34T", "11 - 36T"})
    return {"Chainrings": selected[0], "Cassette": selected[1]}


def pair(label):
    match = re.fullmatch(r"(\d{2}) x (\d{2}) \(\d\.\d{2}\)", label)
    require(match)
    return f"{match[1]}×{match[2]}"


def profiles(root):
    # The pager includes clipped pieces of adjacent profiles. Only read the central card.
    result = {}
    for slot, title in (("S1", "Semi-Synchronized Shift"), ("S2", "Synchronized shift")):
        pager = one(nodes(root, "view_pager_" + slot.lower()))
        left, _, right, _ = bounds(pager)

        def field(name, *, optional=False):
            visible = [n for n in nodes(pager, "text_" + name)
                       if left < bounds(n)[0] < bounds(n)[2] < right]
            return None if optional and not visible else text(one(visible))

        require(field("title_type_pager") == title)
        interval = field("shift_limit", optional=True)
        if interval in {"Normal", "Slow", "Very slow", "Very Slow"}:
            result[slot + " interval"] = interval.capitalize()
        for direction in ("up", "down"):
            before, after = field(direction), field(direction + "_set_value")
            if slot == "S1":
                require(before == "Front " + direction)
                match = re.fullmatch(r"(Rear (?:up|down) [0-4]) gears?", after)
                require(match)
                result["S1 " + before.lower()] = match[1]
            else:
                result["S2 " + direction] = f"{pair(before)} → {pair(after)}"
    return result


def adjustments(root):
    connected(root)
    result = {}
    for field in nodes(root, "text_value"):
        title = row_title(root, field).lower()
        if title not in {"front shifting unit", "rear shifting unit"}:
            continue
        key = title.split()[0].title() + " adjustment"
        require(key not in result)
        offset = text(field).replace("−", "-")
        require(re.fullmatch(r"[+-]?\d{1,2}", offset) and abs(int(offset)) <= 18)
        result[key] = str(int(offset))
    require(len(result) == 2)
    return result


def adb(*args):
    sdk = Path(os.environ.get("ANDROID_HOME", Path.home() / "Library/Android/sdk"))
    executable = shutil.which("adb") or sdk / "platform-tools/adb"
    return subprocess.run([executable, *args], capture_output=True, timeout=25, check=True).stdout


def screen():
    data = adb("shell", "-tt", "uiautomator", "dump", "/dev/tty")
    start, end = data.index(b"<hierarchy"), data.rindex(b"</hierarchy>")
    root = ET.fromstring(data[start:end + len(b"</hierarchy>")])
    require(all(n.get("package") == PACKAGE and n.get("password") != "true" for n in root.iter("node")))
    require(value(root, "text_app_version") == "5.4.8")
    return root


def save(directory, readings, day, *, captured_at=None, source="Cyclist 5.4.8"):
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    record = {"format": "ritzel-observation-v1", "date": day, "source": source, "readings": readings}
    if captured_at:
        record["capturedAt"] = captured_at
    prefixes = {"Live paddles": "paddles-", "Di2 settings": "settings-", "Di2 unit replies": "units-"}
    prefix = prefixes.get(source, "cyclist-")
    with tempfile.NamedTemporaryFile("w", dir=directory, encoding="utf-8", prefix=prefix,
                                     suffix=".json", delete=False) as file:
        json.dump(record, file, ensure_ascii=False, indent=2)
        file.write("\n")
    return Path(file.name)


def main():
    print("Use one stationary bike in Cyclist. Leave all settings unchanged. Never apply settings or start an update.")
    readings = {}
    for page, read in [
        ("Switch after loading both levers", switches), ("Connected Update tab", firmware),
        ("Multi shift", multi),
        ("Chainrings and cassette", teeth), ("S1/S2 preview", profiles),
        ("Customize with Wireless settings visible", wireless),
        ("Connected Maintenance tab", adjustments),
    ]:
        while True:
            if input(f"{page} — Enter to read, s to skip > ").strip().lower() == "s":
                break
            try:
                readings.update(read(screen()))
                print("Read.")
                break
            except (OSError, ValueError, ET.ParseError, subprocess.SubprocessError):
                print("Could not verify this screen. Check the phone and ADB connection.")
    if readings:
        stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        print("Partial observation saved in", save(Path("data"), readings, stamp[:10], captured_at=stamp))


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        print("Stopped.")
    finally:
        print("Disconnect in Cyclist and verify normal shifting before riding.")
