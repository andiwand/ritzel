"""Build the local Chrome setup page or register its macOS native host."""

import argparse
import json
from pathlib import Path
import re
import shlex
import shutil
import sys

ROOT = Path(__file__).resolve().parents[1]
NAME = "at.stefl.ritzel"
HOSTS = Path.home() / "Library/Application Support/Google/Chrome/NativeMessagingHosts"


def build(out):
    source = ROOT / "tools/extension"
    assets = ROOT / "website"
    files = {name: source / name for name in ("manifest.json", "open.js", "index.html", "setup.css", "setup.js")}
    for name in ("style.css", "font/Archivo.woff2", "font/OFL.txt", "icon-192.png",
                 "app/backup.js", "app/demo.js", "app/observations.js", "app/views.js",
                 "app/picture.js", "app/firmware.js", "app/updates.js",
                 "app/wired.js", "app/images.js", "app/records.js"):
        files[name] = assets / name
    if out.is_symlink() or any(p.is_symlink() or (p.is_file() and str(p.relative_to(out)) not in files)
                               for p in out.rglob("*")):
        raise ValueError("Use a separate extension output directory.")
    for name, path in files.items():
        dest = out / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, dest)


def register(extension, hosts=HOSTS, root=ROOT):
    if not re.fullmatch("[a-p]{32}", extension):
        raise ValueError("Use the ID shown in chrome://extensions.")
    node = shutil.which("node")
    if not node:
        raise ValueError("Install Node.js first.")
    origin = f"chrome-extension://{extension}/"
    launcher = root / "build/ritzel-host"
    manifest = hosts / f"{NAME}.json"
    launcher.parent.mkdir(parents=True, exist_ok=True)
    hosts.mkdir(parents=True, exist_ok=True)
    script = f"""#!/bin/sh
set -eu
cd {shlex.quote(str(root))}
export PATH={shlex.quote(str(Path(node).parent))}:/usr/bin:/bin
[ "$1" = "{origin}" ] || exit 1
exec {shlex.quote(sys.executable)} -m tools.browser_host
"""
    config = dict(name=NAME, description="Ritzel local setup", path=str(launcher),
                  type="stdio", allowed_origins=[origin])
    files = ((launcher, script), (manifest, json.dumps(config, indent=2) + "\n"))
    for path, content in files:
        if path.is_symlink() or (path.exists() and path.read_text() != content):
            raise ValueError(f"Remove the previous registration first. Refusing to replace {path}")
    for path, content in files:
        if not path.exists():
            with path.open("x") as stream:
                stream.write(content)
    launcher.chmod(0o700)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--register", metavar="EXTENSION_ID")
    args = parser.parse_args()
    if args.register:
        register(args.register)
    else:
        build(ROOT / "build/ritzel-extension")
