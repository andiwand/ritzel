#!/usr/bin/env python3
"""Build a static site from website/ and a WebAssembly distribution."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile

here = Path(__file__).resolve().parent
assets = (
    "index.html", "protocol.html", "404.html", "style.css", "sw.js", "manifest.webmanifest",
    "app/main.js", "app/views.js", "app/picture.js", "app/app.css",
    "app/backup.js", "app/maintenance.js", "app/firmware.js", "app/updates.js", "app/wired.js", "app/images.js",
    "app/observations.js", "app/readings.js", "app/records.js", "app/demo.js",
    "protocol/main.js", "protocol/data.js", "protocol/protocol.css",
    "font/Archivo.woff2", "font/OFL.txt", "icon.svg", "apple-touch-icon.png",
    "icon-192.png", "icon-512.png", "icon-maskable.png", "og.png",
)
bindings = ("index.js", "link.js", "di2.mjs", "di2.wasm", "LICENSE")


def write_worker(out):
    # The service worker keeps these. Its version changes with any of them.
    skip = {"sw.js", "404.html", "og.png", "font/OFL.txt"}
    files = sorted(p for p in assets if p not in skip)
    files.extend(f"app/di2/{name}" for name in bindings if name != "LICENSE")
    digest = hashlib.sha256((out / "sw.js").read_bytes())
    for name in files:
        digest.update(name.encode() + b"\0" + (out / name).read_bytes())
    worker = (out / "sw.js").read_text()
    worker = worker.replace('"ritzel-dev"', f'"ritzel-{digest.hexdigest()[:12]}"')
    worker = worker.replace("const files = [];", f"const files = {json.dumps(['./', *files])};")
    (out / "sw.js").write_text(worker)


def check_links(out):
    # Every local file that a page or a module names must exist.
    missing = []
    for page in [*out.rglob("*.html"), *out.rglob("*.js"), *out.rglob("*.css")]:
        text = page.read_text()
        if page.suffix == ".html":
            refs = re.findall(r'(?:href|src)="([^"#:$]+)(?:#[^"]*)?"', text)
        elif page.suffix == ".js":
            refs = re.findall(r'from "(\.[^"]+)"', text)
        else:
            refs = re.findall(r'url\(([^")]+)\)', text)
        for ref in refs:
            target = out / ref.removeprefix("/ritzel/") if ref.startswith("/") else page.parent / ref
            if not target.exists():
                missing.append(f"{page.relative_to(out)}: {ref}")
    for icon in json.loads((out / "manifest.webmanifest").read_text())["icons"]:
        if not (out / icon["src"]).exists():
            missing.append(f"manifest.webmanifest: {icon['src']}")
    if missing:
        raise SystemExit("\n".join(missing))


def check_output(out, site):
    """Only replace a previous build with no unrelated files."""
    worker = out / "sw.js"
    version = r'const version = "ritzel-[0-9a-f]{12}";'
    if worker.is_symlink() or not worker.is_file() or not re.search(version, worker.read_text()):
        raise SystemExit(f"{out} is not a built site")
    for path in out.rglob("*"):
        target = site / path.relative_to(out)
        if path.is_symlink() or not target.exists() or path.is_dir() != target.is_dir():
            raise SystemExit(f"Unexpected file in output directory: {path}")


def build(library, out):
    if out.is_symlink():
        raise SystemExit(f"Refusing to replace symlink {out}")
    library, out = library.resolve(), out.resolve()
    for source in (here, library):
        if out == source or out in source.parents or source in out.parents:
            raise SystemExit(f"Output overlaps source directory {source}")

    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as temp:
        site = Path(temp) / "site"
        for name in assets:
            target = site / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(here / name, target)
        (site / "app/di2").mkdir()
        for name in bindings:
            shutil.copyfile(library / name, site / "app/di2" / name)
        write_worker(site)
        check_links(site)

        previous = Path(temp) / "previous"
        if out.exists():
            check_output(out, site)
            out.rename(previous)
        try:
            site.rename(out)
        except OSError:
            if previous.exists():
                previous.rename(out)
            raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("library", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    build(args.library, args.out)
    print(f"{args.out}: all local links work")
