"""Record percentages from one Cyclist screenshot. Do not retain recognized text."""

import argparse
from datetime import date
import json
from pathlib import Path
import subprocess
import tempfile


def capture(image, day):
    script = Path(__file__).with_name("usage.swift")
    result = subprocess.run(["swift", str(script), str(image.resolve())], check=True, capture_output=True, timeout=120)
    usage = json.loads(result.stdout)
    return dict(format="ritzel-maintenance-v1", faults=[], usage=usage, date=day.isoformat())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("screenshot", type=Path)
    parser.add_argument("date", type=date.fromisoformat, help="Date shown or recorded, YYYY-MM-DD")
    args = parser.parse_args()
    try:
        record = capture(args.screenshot, args.date)
    except (OSError, ValueError, subprocess.SubprocessError):
        parser.error("Use a full English Cyclist gear usage screenshot with both rings selected on macOS.")
    Path("data").mkdir(mode=0o700, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir="data", prefix="usage-", suffix=".json", delete=False) as output:
        json.dump(record, output)
    print("Check the percentages against the screenshot before using", output.name)
