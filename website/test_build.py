from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import build


class SiteTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.library = Path(temp.name) / "library"
        self.out = Path(temp.name) / "site"
        self.library.mkdir()
        for name in build.bindings:
            (self.library / name).touch()

    def test_rebuild_updates_cache_and_preserves_last_good_site_on_error(self):
        build.build(self.library, self.out)
        worker = self.out / "sw.js"
        before = worker.read_text()
        self.assertIn("app/di2/di2.wasm", before)
        self.assertFalse((self.out / "test_build.py").exists())
        wasm = self.library / "di2.wasm"
        wasm.write_bytes(b"new")
        build.build(self.library, self.out)
        self.assertNotEqual(worker.read_text(), before)
        wasm.unlink()
        with self.assertRaises(FileNotFoundError):
            build.build(self.library, self.out)
        self.assertEqual((self.out / "app/di2/di2.wasm").read_bytes(), b"new")

    def test_refuse_overlapping_paths(self):
        source = self.out.parent / "source"
        with patch.object(build, "here", source.resolve()):
            for path in (self.library, self.library.parent, source, source / "site"):
                with self.assertRaisesRegex(SystemExit, "overlaps"):
                    build.build(self.library, path)

    def test_refuse_an_unrelated_site(self):
        self.out.mkdir()
        worker = self.out / "sw.js"
        worker.write_text("unrelated")
        with self.assertRaisesRegex(SystemExit, "not a built site"):
            build.build(self.library, self.out)
        self.assertEqual(worker.read_text(), "unrelated")

    def test_keep_unexpected_files(self):
        build.build(self.library, self.out)
        extra = self.out / "notes"
        extra.touch()
        with self.assertRaisesRegex(SystemExit, "Unexpected file"):
            build.build(self.library, self.out)
        self.assertTrue(extra.exists())
