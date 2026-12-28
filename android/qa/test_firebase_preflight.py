"""Offline-only tests. All credentials in these fixtures are fake markers."""
import contextlib
import copy
import io
import json
from pathlib import Path
import tempfile
import unittest
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import firebase_preflight as check  # noqa: E402


FAKE_KEY = "only-a-test-marker-not-a-credential"
FAKE_WEB = f"{check.PROJECT_NUMBER}-invented-web-client.apps.googleusercontent.com"
FAKE_ANDROID = f"{check.PROJECT_NUMBER}-invented-android-client.apps.googleusercontent.com"


def fixture():
    return {
        "project_info": {
            "project_id": check.PROJECT_ID,
            "project_number": check.PROJECT_NUMBER,
        },
        "client": [{
            "client_info": {
                "mobilesdk_app_id": check.ANDROID_APP_ID,
                "android_client_info": {"package_name": check.PACKAGE_NAME},
            },
            "api_key": [{"current_key": FAKE_KEY}],
            "oauth_client": [
                {"client_type": 3, "client_id": FAKE_WEB},
                {
                    "client_type": 1,
                    "client_id": FAKE_ANDROID,
                    "android_info": {
                        "package_name": check.PACKAGE_NAME,
                        "certificate_hash": check.CERT_SHA1.lower(),
                    },
                },
            ],
        }],
    }


class ConfigTests(unittest.TestCase):
    def assert_rejected(self, data, message):
        with self.assertRaisesRegex(check.ConfigError, message):
            check.validate_config(data)

    def test_valid_config(self):
        check.validate_config(fixture())

    def test_colon_separated_certificate_and_other_debug_certificate(self):
        data = fixture()
        android = data["client"][0]["oauth_client"][1]
        android["android_info"]["certificate_hash"] = ":".join(
            check.CERT_SHA1[i:i + 2] for i in range(0, 40, 2)
        )
        other = copy.deepcopy(android)
        other["android_info"]["certificate_hash"] = "0" * 40
        data["client"][0]["oauth_client"].insert(1, other)
        check.validate_config(data)

    def test_other_app_client_is_ignored(self):
        data = fixture()
        other = copy.deepcopy(data["client"][0])
        other["client_info"]["android_client_info"]["package_name"] = "invalid.test"
        data["client"].insert(0, other)
        check.validate_config(data)

    def test_no_project_substitution(self):
        data = fixture()
        data["project_info"]["project_id"] = "another-test-project"
        self.assert_rejected(data, "Projet Firebase inattendu")
        data = fixture()
        data["project_info"]["project_number"] = "1234567890"
        self.assert_rejected(data, "Numéro du projet")

    def test_no_package_substitution_or_ambiguity(self):
        data = fixture()
        data["client"][0]["client_info"]["android_client_info"]["package_name"] = "invalid.test"
        self.assert_rejected(data, "unique client Firebase")
        data = fixture()
        data["client"].append(copy.deepcopy(data["client"][0]))
        self.assert_rejected(data, "unique client Firebase")

    def test_no_app_id_substitution(self):
        data = fixture()
        data["client"][0]["client_info"]["mobilesdk_app_id"] += "-bad"
        self.assert_rejected(data, "Identifiant de l’application")

    def test_missing_api_key(self):
        for key in ("", "  ", 42, None):
            with self.subTest():
                data = fixture()
                data["client"][0]["api_key"][0]["current_key"] = key
                self.assert_rejected(data, "clé d’API Android")

    def test_no_oauth_web_client_or_invalid_first_client(self):
        data = fixture()
        del data["client"][0]["oauth_client"][0]
        self.assert_rejected(data, "OAuth Web")
        for value in ("invalid", "1234-foreign.apps.googleusercontent.com", FAKE_WEB + ".evil"):
            with self.subTest():
                data = fixture()
                data["client"][0]["oauth_client"].insert(0, {"client_type": 3, "client_id": value})
                self.assert_rejected(data, "OAuth Web")

    def test_initial_file_without_android_oauth_is_rejected(self):
        data = fixture()
        data["client"][0]["oauth_client"].pop()
        self.assert_rejected(data, "OAuth Android")

    def test_android_oauth_must_match_package_certificate_and_project(self):
        for change in (
            {"android_info": {"package_name": "invalid.test", "certificate_hash": check.CERT_SHA1}},
            {"android_info": {"package_name": check.PACKAGE_NAME, "certificate_hash": "0" * 40}},
            {"android_info": {"package_name": check.PACKAGE_NAME, "certificate_hash": "6aac8956ff0c89eff2de890f0c30867bf6098714"}},
            {"android_info": {"package_name": check.PACKAGE_NAME, "certificate_hash": check.CERT_SHA1 + ":"}},
            {"client_id": "1234-foreign.apps.googleusercontent.com"},
            {"client_type": True},
            {"client_type": "1"},
        ):
            with self.subTest():
                data = fixture()
                data["client"][0]["oauth_client"][1].update(change)
                self.assert_rejected(data, "OAuth Android")

    def test_malformed_structures(self):
        for data in (None, [], {"project_info": []}):
            with self.subTest():
                self.assert_rejected(data, "configuration|Projet Firebase")
        data = fixture()
        data["client"] = [True, [], "bad"]
        self.assert_rejected(data, "unique client Firebase")
        data = fixture()
        data["client"][0]["oauth_client"] = [True, [], "bad"]
        self.assert_rejected(data, "OAuth Web")


class CliTests(unittest.TestCase):
    def invoke(self, args):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            status = check.main(args)
        return status, out.getvalue(), err.getvalue()

    def test_json_success_does_not_claim_signature_or_app_check(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "fixture.json"
            path.write_text(json.dumps(fixture()), encoding="utf-8")
            code, out, err = self.invoke([str(path)])
            self.assertEqual(code, 0)
            self.assertEqual(err, "")
            self.assertIn("non vérifiés", out)
            self.assertNotIn(FAKE_KEY, out)
            self.assertNotIn(FAKE_WEB, out)
            self.assertNotIn(FAKE_ANDROID, out)
            self.assertNotIn(str(path), out)

    def test_config_error_does_not_expose_json_values(self):
        data = fixture()
        data["project_info"]["project_number"] = FAKE_KEY
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "fixture.json"
            path.write_text(json.dumps(data), encoding="utf-8")
            code, out, err = self.invoke([str(path)])
            self.assertEqual(code, 1)
            self.assertEqual(out, "")
            self.assertIn("Numéro du projet", err)
            self.assertNotIn(FAKE_KEY, err)
            self.assertNotIn(str(path), err)

    def test_invalid_missing_duplicate_and_oversize_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "fixture.json"
            for raw in (
                b"{" + FAKE_KEY.encode(),
                b"\xff",
                b'{"a":1,"a":2}',
                b'{"a":NaN}',
                b" " * (check.MAX_CONFIG_BYTES + 1),
                (b'{"n":' + b"9" * 5000 + b"}"),
            ):
                with self.subTest():
                    path.write_bytes(raw)
                    code, out, err = self.invoke([str(path)])
                    self.assertEqual(code, 1)
                    self.assertEqual(out, "")
                    self.assertNotIn(FAKE_KEY, err)
                    self.assertNotIn(str(path), err)
            path.unlink()
            self.assertEqual(self.invoke([str(path)])[0], 1)
        self.assertEqual(self.invoke(["broken\x00path"])[0], 1)

    def test_bad_arguments_are_not_echoed(self):
        code, out, err = self.invoke(["--" + FAKE_KEY])
        self.assertEqual(code, 2)
        self.assertNotIn(FAKE_KEY, out + err)


if __name__ == "__main__":
    unittest.main()
