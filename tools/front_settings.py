"""Compare two local front-unit recordings against the reference Cyclist profile."""

import argparse
import json
from pathlib import Path
import subprocess

from ritzel_di2 import parse_front_exchange
from tools.buttons import VERSIONS, backup_values

PRIMARY = {"Semi 1 up", "Semi 1 down", "Synchro 2 up", "Synchro 2 down"}
SECONDARY = {f"Secondary {mode} {direction}" for mode in (1, 2) for direction in ("up", "down")}
FIELDS = PRIMARY | SECONDARY | {"Front adjustment", "Front shift interval", "Chainrings"}
COGS = {
    "11 - 34T": [34, 30, 27, 24, 21, 19, 17, 15, 14, 13, 12, 11],
    "11 - 36T": [36, 32, 28, 24, 21, 19, 17, 15, 14, 13, 12, 11],
}


def decode(samples):
    if not isinstance(samples, list) or len(samples) != len(FIELDS):
        raise ValueError
    readings = {}
    for pair in samples:
        if not isinstance(pair, list) or len(pair) != 2 or not all(isinstance(s, str) for s in pair):
            raise ValueError
        field = parse_front_exchange(*(bytes.fromhex(s) for s in pair))
        if field is None or field[0] in readings:
            raise ValueError
        readings[field[0]] = field[1]
    if readings.keys() != FIELDS:
        raise ValueError
    return readings


def compare(before, first, second):
    if any(before.get(k) != v for k, v in VERSIONS.items()):
        raise ValueError
    values = decode(first)
    if values != decode(second):
        raise ValueError
    cogs = COGS[before["Cassette"]]
    big, small = values["Chainrings"].removesuffix("T").split(" - ")
    projected = {name: values[name] for name in ("Chainrings", "Front adjustment")}
    for direction, start, end, reverse in (("up", small, big, "down"), ("down", big, small, "up")):
        steps = values[f"Semi 1 {direction}"]
        projected[f"S1 front {direction}"] = f"Rear {reverse} {steps}"
        a, b = map(int, values[f"Synchro 2 {direction}"].split(" -> "))
        projected[f"S2 {direction}"] = f"{start}×{cogs[a-1]} → {end}×{cogs[b-1]}"
    return [(key, before[key], value) for key, value in projected.items()]


def read(path):
    with path.open("rb") as stream:
        data = stream.read(16385)
    if len(data) > 16384:
        raise ValueError
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("backup", type=Path)
    parser.add_argument("first", type=Path)
    parser.add_argument("second", type=Path)
    args = parser.parse_args()
    try:
        if args.first.samefile(args.second):
            raise ValueError
        rows = compare(backup_values(read(args.backup)), json.loads(read(args.first)),
                       json.loads(read(args.second)))
    except (ValueError, KeyError, TypeError, RecursionError, OSError, subprocess.SubprocessError):
        parser.error("Use a timestamped reference backup and two agreeing front recordings. Check every row.")
    for name, old, found in rows:
        print(f"{name} · Cyclist {old} · Projected {found}")
    print("Both samples agree. Secondary rows and the front interval have no verified screen mapping.")
    if any(old != found for _, old, found in rows):
        parser.exit(1, "The projection differs from Cyclist.\n")


if __name__ == "__main__":
    main()
