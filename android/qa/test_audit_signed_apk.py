"""Synthetic fixture tests: never imply verification of a real APK."""
import hashlib
from pathlib import Path
import tempfile
import unittest
import warnings
import zipfile

from audit_signed_apk import (AuditError, SHA1, SHA256, REQUIRED_ASSETS, inventory,
                              verify_signers, verify_badging, verify_manifest, verify_assets)

SIGNERS = f"""Verifies
Verified using v2 scheme (APK Signature Scheme v2): true
Verified using v3 scheme (APK Signature Scheme v3): true
Number of signers: 1
Signer #1 certificate SHA-256 digest: {SHA256}
Signer #1 certificate SHA-1 digest: {SHA1}
"""
BADGING = """package: name='com.renaxdrums.metronome' versionCode='2' versionName='1.0.1'
sdkVersion:'26'
targetSdkVersion:'35'
uses-permission: name='android.permission.INTERNET'
launchable-activity: name='com.renaxdrums.metronome.cloud.CloudMainActivity' label='' icon=''
"""
MANIFEST = """    A: android:allowBackup(0x01010280)=(type 0x12)0x0
    A: android:usesCleartextTraffic(0x010104ec)=(type 0x12)0x0
"""


class SignedAuditTests(unittest.TestCase):
    def test_signers_match(self):
        verify_signers(SIGNERS)

    def test_wrong_signer(self):
        with self.assertRaises(AuditError):
            verify_signers(SIGNERS.replace(SHA256, "0"*64))
        with self.assertRaises(AuditError):
            verify_signers(SIGNERS.replace(SHA256, "595e5c260d9e1fe7aeb208b59cff873c28eb933f56f1269067c19878c71eaa2a")
                           .replace(SHA1, "6aac8956ff0c89eff2de890f0c30867bf6098714"))

    def test_multiple_signers(self):
        with self.assertRaises(AuditError):
            verify_signers(SIGNERS.replace("signers: 1", "signers: 2"))

    def test_unsigned_or_v3_missing(self):
        with self.assertRaises(AuditError):
            verify_signers(SIGNERS.replace("v3): true", "v3): false"))

    def test_badging(self):
        self.assertEqual(verify_badging(BADGING, 35), ["android.permission.INTERNET"])

    def test_unapproved_permissions(self):
        for permission in ["RECORD_AUDIO", "READ_EXTERNAL_STORAGE", "CAMERA"]:
            with self.subTest(permission=permission), self.assertRaises(AuditError):
                verify_badging(BADGING + f"uses-permission: name='android.permission.{permission}'\n", 35)

    def test_wrong_package_or_target_or_debuggable(self):
        for content in [BADGING.replace("com.renaxdrums.metronome", "other"),
                        BADGING.replace("35", "36"), BADGING.replace("1.0.1", "1.0.0"), BADGING + "application-debuggable\n"]:
            with self.subTest(content=content), self.assertRaises(AuditError):
                verify_badging(content, 35)

    def test_reject_legacy_or_duplicate_launcher(self):
        for content in [BADGING.replace('.cloud.CloudMainActivity', '.MainActivity'),
                        BADGING + "launchable-activity: name='com.example.Other'\n",
                        BADGING.split('launchable-activity:')[0]]:
            with self.subTest(content=content), self.assertRaises(AuditError):
                verify_badging(content, 35)

    def test_manifest_flags(self):
        verify_manifest(MANIFEST)
        for content in [MANIFEST.replace("0x0\n", "0xffffffff\n"), "",
                        MANIFEST+"    A: android:debuggable(0x0101000f)=(type 0x12)0xffffffff\n"]:
            with self.subTest(content=content), self.assertRaises(AuditError):
                verify_manifest(content)

    def test_archive(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            assets = root / "assets"
            data = {n: b"fixture" for n in REQUIRED_ASSETS | {"site/audio.wav"}}
            for name, value in data.items():
                target = assets / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(value)
            expected = inventory(assets)
            reference = {"audio.wav": hashlib.sha256(b"fixture").hexdigest()}
            apk = root / "fixture.apk"
            def write(extra=None, mutate=None):
                with zipfile.ZipFile(apk, "w") as archive:
                    archive.writestr("AndroidManifest.xml", b"fixture")
                    archive.writestr("classes.dex", b"fixture")
                    for name, value in data.items():
                        archive.writestr("assets/"+name, b"wrong" if name == mutate else value)
                    if extra:
                        with warnings.catch_warnings():
                            warnings.simplefilter("ignore", UserWarning)
                            archive.writestr(extra, b"fixture")
            write()
            self.assertEqual(verify_assets(apk, expected, reference), len(data))
            for extra in ["assets/site/extra.js", "assets/site/index.html", "assets/../bad"]:
                write(extra=extra)
                with self.subTest(extra=extra), self.assertRaises(AuditError):
                    verify_assets(apk, expected, reference)
            write(mutate="site/audio.wav")
            with self.assertRaises(AuditError):
                verify_assets(apk, expected, reference)
            write()
            with self.assertRaises(AuditError):
                verify_assets(apk, expected, {"audio.wav": "wrong"})


if __name__ == "__main__":
    unittest.main()
