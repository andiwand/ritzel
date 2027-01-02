"""Audit normalized Cyclist settings offline. Never open Bluetooth or generate commands."""

import argparse
import json
from pathlib import Path

from ritzel_di2 import parse_unit_reply, parse_unit_write

MULTI = {"Interval", "Multi-shift mask", "Multi-shift limits"}
CONTROL = {"Gear control front 1", "Gear control front 2"}
MAPS = {
    f"{family} {mode} {direction}"
    for family in ("Synchro", "Secondary")
    for mode in (1, 2)
    for direction in ("up", "down")
}
DRIVETRAIN = MAPS | CONTROL | {"Chainrings", "Cassette"}


def decode(samples, parser):
    if not isinstance(samples, list) or not 1 <= len(samples) <= len(DRIVETRAIN):
        raise ValueError("Expected one to twelve tagged samples per step.")
    values = {}
    for sample in samples:
        if not isinstance(sample, str) or len(sample) > 17:
            raise ValueError("Expected a short hex sample.")
        try:
            result = parser(bytes.fromhex(sample))
        except ValueError:
            result = None
        if result is None or result[0] in values:
            raise ValueError("Unknown, malformed or duplicate sample.")
        values[result[0]] = result[1]
    return values


def review(steps):
    if not isinstance(steps, list) or len(steps) != 6:
        raise ValueError("Expected two baselines, change, readback, undo and recheck.")
    before, repeat, change, after, undo, final = [
        decode(samples, parse_unit_write if i in (2, 4) else parse_unit_reply)
        for i, samples in enumerate(steps)
    ]
    if before.keys() not in (MULTI, {"Wireless"}, DRIVETRAIN) or before != repeat:
        raise ValueError("Both original readings must agree and cover the entire group.")
    if not change.keys() <= before.keys() or not undo.keys() <= before.keys():
        raise ValueError("Operation outside the recorded group.")
    if (before | change) != after:
        raise ValueError("Readback differs from the proposed change.")
    changed = [name for name in before if before[name] != after[name]]
    if len(changed) != 1:
        raise ValueError("Expected exactly one changed setting.")
    name = changed[0]
    old, new = before[name], after[name]
    if name == "Multi-shift limits" and all(a != b for a, b in zip(old.split(" / "), new.split(" / "))):
        raise ValueError("Both directional limits changed.")
    if name == "Multi-shift mask" and (int(old) ^ int(new)).bit_count() != 1:
        raise ValueError("Multiple switch bits changed.")
    if (after | undo) != before or final != before:
        raise ValueError("Undo or final reading differs from the original group.")
    return name, old, new, final[name]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trial", type=Path)
    args = parser.parse_args()
    try:
        with args.trial.open("rb") as stream:
            data = stream.read(4097)
        if len(data) > 4096:
            raise ValueError
        steps = json.loads(data)
    except (OSError, ValueError, RecursionError):
        parser.error("Expected a local JSON trial of at most 4 KiB.")
    try:
        name, old, new, restored = review(steps)
    except ValueError as error:
        parser.error(str(error))
    print(f"{name} · Original {old} · Readback {new} · Recheck {restored}")
    print("The model agrees. Bike identity, persistence and recovery remain unverified.")


if __name__ == "__main__":
    main()
