"""Inventory reference-bike firmware in a local Cyclist APK. Never extract or send an image."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import struct
import subprocess
import tempfile
from zipfile import BadZipFile, ZipFile

from tools.cyclist import PACKAGE

# SHA-256 of the public signing certificate on the owner's installed Cyclist 5.4.8 base APK.
SIGNER = "4670436569eabd6ea8392b9f844fc23a574c35bffe463a537620452495d3c6bb"
LIMIT = 256 * 1024 * 1024
ASSET = re.compile(r"assets/Firmware/(3?RDR7150-D|FDR7150|STR7170|BTDN300)\.([1-9]\d{0,2}\.\d{1,3}\.\d{1,3})\.dat")
# Series, unit, DCAS version and microcontroller generation. See spec/firmware.md.
HEADERS = {
    "RDR7150-D": (45, 4, 4, 1),
    "3RDR7150-D": (45, 4, 4, 3),
    "FDR7150": (45, 3, 4, 1),
    "STR7170": (45, 1, 4, 1),
    "BTDN300": (37, 0, 4, 1),
}


def sdk_tool(name):
    installed = shutil.which(name)
    if installed:
        return installed
    sdk = Path(os.environ.get("ANDROID_HOME", Path.home() / "Library/Android/sdk"))
    return str(sdk / "build-tools/36.0.0" / name)


def output(name, *args):
    return subprocess.run([sdk_tool(name), *args], check=True, capture_output=True,
                          timeout=60, encoding="utf-8").stdout


def identify(apk):
    certs = output("apksigner", "verify", "--print-certs", apk)
    digests = re.findall(r"^Signer #\d+ certificate SHA-256 digest: ([0-9a-fA-F]{64})$", certs, re.MULTILINE)
    if [value.lower() for value in digests] != [SIGNER]:
        raise ValueError("Unexpected signing certificate")
    package = output("aapt", "dump", "badging", apk)
    match = re.match(r"package: name='([^']+)' versionCode='\d+' versionName='(\d{1,3}\.\d{1,3}\.\d{1,3})'", package)
    if not match or match[1] != PACKAGE:
        raise ValueError("Unexpected Android package")
    return match[2]


def image_info(entry, match, data, source, release):
    family, version = match.groups()
    if len(data) < 50 or tuple(data[40:44]) != HEADERS[family]:
        raise ValueError("Unrecognized DCAS-X image")
    embedded = f"{data[16] >> 4}.{data[16] & 15}.{data[17]}"
    if embedded != version or data[18] or int.from_bytes(data[24:28], "little") != len(data):
        raise ValueError("Image version or size mismatch")

    required = tuple(data[44:47])
    if not required[0] or required > tuple(map(int, release.split("."))):
        raise ValueError("Unsupported Cyclist version")

    # ZIP local extra fields can differ from the central directory.
    source.seek(entry.header_offset)
    header = source.read(30)
    if len(header) != 30 or header[:4] != b"PK\x03\x04" or entry.compress_type not in (0, 8):
        raise ValueError("Unsupported ZIP member")
    name_size, extra_size = struct.unpack_from("<HH", header, 26)
    offset = source.tell() + name_size + extra_size
    return dict(family=family, version=version, size=len(data), sha256=hashlib.sha256(data).hexdigest(),
                series=data[40], unit=data[41], dcas=data[42], generation=data[43],
                required=".".join(map(str, required)), offset=offset,
                compressed=entry.compress_size, method=entry.compress_type)


def inventory(apk):
    release = identify(apk)
    files = []
    seen = set()
    with ZipFile(apk) as archive, apk.open("rb") as source:
        for entry in archive.infolist():
            match = ASSET.fullmatch(entry.filename)
            if not match:
                continue
            if (entry.filename in seen or entry.orig_filename != entry.filename or
                    not 0 < entry.file_size <= 2 * 1024 * 1024 or len(files) >= 32):
                raise ValueError("Ambiguous or oversized image")
            seen.add(entry.filename)
            files.append(image_info(entry, match, archive.read(entry), source, release))
    if not files:
        raise ValueError("No matching firmware assets")
    return dict(format="ritzel-firmware-inventory-v2", cyclist=release, files=files)


def inspect(path):
    if not stat.S_ISREG(path.stat().st_mode) or not 0 < path.stat().st_size <= LIMIT:
        raise ValueError("Expected a local APK")
    # Verify and inspect the same private snapshot, even if the original path changes.
    with tempfile.TemporaryDirectory() as folder:
        apk = Path(folder) / "base.apk"
        with path.open("rb") as source, apk.open("xb") as target:
            for chunk in iter(lambda: source.read(1024 * 1024), b""):
                if target.tell() + len(chunk) > LIMIT:
                    raise ValueError("APK too large")
                target.write(chunk)
        return inventory(apk)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    try:
        record = inspect(parser.parse_args().apk)
    except (OSError, ValueError, BadZipFile, RuntimeError, subprocess.SubprocessError):
        parser.error("Cannot verify this Cyclist APK. Check the installed base APK, Android build tools and Java.")
    Path("data").mkdir(mode=0o700, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir="data", prefix="firmware-", suffix=".json", delete=False) as file:
        json.dump(record, file, indent=2)
    print(f"Cyclist {record['cyclist']} · {len(record['files'])} files · {file.name}")
    print("The Android signer matches the reference installation. Hardware compatibility remains unknown.")


if __name__ == "__main__":
    main()
