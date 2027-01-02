"""Offline APK checks. Never use a real firmware image in the tests."""

import hashlib
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZIP_DEFLATED, ZipFile
import zlib

from tools import firmware as fw


def image(family="STR7170"):
    data = bytearray(128)
    data[16] = 0x44
    data[24] = len(data)
    data[44:47] = (5, 4, 8)
    data[40:44] = {
        "RDR7150-D": (45, 4, 4, 1),
        "3RDR7150-D": (45, 4, 4, 3),
        "STR7170": (45, 1, 4, 1),
    }[family]
    return data


class FirmwareTest(unittest.TestCase):
    def setUp(self):
        self.apk = Path(self.enterContext(tempfile.TemporaryDirectory())) / "base.apk"
        self.signer = f"Signer #1 certificate SHA-256 digest: {fw.SIGNER}\n"
        self.package = f"package: name='{fw.PACKAGE}' versionCode='1' versionName='5.4.8'"
        self.output = self.enterContext(patch.object(fw, "output", side_effect=[self.signer, self.package]))

    def test_inventory_keeps_variants_and_ignores_unrelated_files(self):
        with ZipFile(self.apk, "w", ZIP_DEFLATED) as archive:
            for name in ["RDR7150-D", "3RDR7150-D", "STR7170", "STR7170extra", "../../STR7170"]:
                data = image(name) if name in fw.HEADERS else b"ignored"
                archive.writestr(f"assets/Firmware/{name}.4.4.0.dat", data)
        report = fw.inspect(self.apk)
        self.assertEqual(report["cyclist"], "5.4.8")
        self.assertEqual([f["family"] for f in report["files"]], ["RDR7150-D", "3RDR7150-D", "STR7170"])
        self.assertEqual(report["files"][2]["sha256"], hashlib.sha256(image()).hexdigest())
        self.assertEqual(report["format"], "ritzel-firmware-inventory-v2")
        self.assertEqual([f["generation"] for f in report["files"]], [1, 3, 1])
        for file in report["files"]:
            start = file["offset"]
            compressed = self.apk.read_bytes()[start:start + file["compressed"]]
            self.assertEqual(zlib.decompress(compressed, -15), image(file["family"]))
        first, second = self.output.call_args_list
        self.assertEqual(first.args[0:3], ("apksigner", "verify", "--print-certs"))
        self.assertEqual(first.args[-1], second.args[-1])
        self.assertFalse(first.args[-1].exists())

    def test_signer_and_package_must_match(self):
        for cert, package in [(self.signer.replace(fw.SIGNER, "0" * 64), self.package),
                              (self.signer * 2, self.package),
                              (self.signer, self.package.replace(fw.PACKAGE, "other"))]:
            self.output.side_effect = [cert, package]
            with self.assertRaises(ValueError):
                fw.identify(self.apk)

    def test_unrecognized_or_empty_image(self):
        for path, body in [("STR7170.4.4.0.dat", b""), ("unknown.dat", b"x")]:
            with ZipFile(self.apk, "w") as archive:
                archive.writestr("assets/Firmware/" + path, body)
            self.output.side_effect = [self.signer, self.package]
            with self.assertRaises(ValueError):
                fw.inspect(self.apk)

    def test_header_corruption_rejected_even_with_matching_apk_identity(self):
        for index in (16, 17, 18, 24, 27, 40, 41, 42, 43, 45, 46):
            with self.subTest(index=index):
                data = image()
                data[index] ^= 1
                with ZipFile(self.apk, "w") as archive:
                    archive.writestr("assets/Firmware/STR7170.4.4.0.dat", data)
                self.output.side_effect = [self.signer, self.package]
                with self.assertRaises(ValueError):
                    fw.inspect(self.apk)

    def test_variant_cannot_be_renamed(self):
        with ZipFile(self.apk, "w") as archive:
            archive.writestr("assets/Firmware/3RDR7150-D.4.4.0.dat", image("RDR7150-D"))
        with self.assertRaises(ValueError):
            fw.inspect(self.apk)
