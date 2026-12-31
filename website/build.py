#!/usr/bin/env python3
"""Puts the website and the WebAssembly library together: website/build.py build/wasm/wasm/dist build/site"""
import hashlib
import json
import pathlib
import re
import shutil
import sys

here = pathlib.Path(__file__).resolve().parent
library, out = (pathlib.Path(arg).resolve() for arg in sys.argv[1:3])

if out.exists():
    if not (out / "sw.js").exists():
        sys.exit(f"{out} exists and is not a built site")
    shutil.rmtree(out)
shutil.copytree(here, out, ignore=shutil.ignore_patterns("build.py", "*.test.mjs", ".*"))
(out / "app/di2").mkdir()
for name in ("index.js", "link.js", "di2.mjs", "di2.wasm", "LICENSE"):
    shutil.copyfile(library / name, out / "app/di2" / name)

# The service worker keeps these. Its version changes with any of them.
skip = {"sw.js", "404.html", "og.png", "font/OFL.txt", "app/di2/LICENSE"}
paths = sorted(p.relative_to(out).as_posix() for p in out.rglob("*") if p.is_file())
files = [p for p in paths if p not in skip]
digest = hashlib.sha256((out / "sw.js").read_bytes())
for name in files:
    digest.update(name.encode() + b"\0" + (out / name).read_bytes())
worker = (out / "sw.js").read_text()
worker = worker.replace('"ritzel-dev"', f'"ritzel-{digest.hexdigest()[:12]}"')
worker = worker.replace("const files = [];", f"const files = {json.dumps(['./', *files])};")
(out / "sw.js").write_text(worker)

# Every local file that a page or a module names must exist.
missing = []
for page in [*out.rglob("*.html"), *out.glob("app/*.js"), *out.rglob("*.css")]:
    text = page.read_text()
    refs = re.findall(r'(?:href|src)="([^"#:$]+)(?:#[^"]*)?"', text) if page.suffix == ".html" else []
    refs += re.findall(r'from "(\.[^"]+)"', text) if page.suffix == ".js" else []
    refs += re.findall(r'url\(([^")]+)\)', text) if page.suffix == ".css" else []
    for ref in refs:
        target = out / ref.removeprefix("/ritzel/") if ref.startswith("/") else page.parent / ref
        if not target.exists():
            missing.append(f"{page.relative_to(out)}: {ref}")
for icon in json.loads((out / "manifest.webmanifest").read_text())["icons"]:
    if not (out / icon["src"]).exists():
        missing.append(f"manifest.webmanifest: {icon['src']}")
if missing:
    sys.exit("\n".join(missing))
print(f"{out}: {len(paths)} files, all local links work")
