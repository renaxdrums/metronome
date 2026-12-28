"""Read-only, fail-closed static gate on the exact signed RENAX APK.
This does NOT validate Firebase, real-device behavior or release readiness.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import stat
import zipfile

from inspect_cloud_manifest import BASE_PERMISSIONS, REVIEWED_PERMISSION_ORIGINS, reviewed_candidate_problems

PACKAGE = "com.renaxdrums.metronome"
CLOUD_LAUNCHER = PACKAGE + ".cloud.CloudMainActivity"
SHA256 = "34b7e99cf6a3f83bdf02c30af203e83dc3898003e0cdfadd6d247640855de494"
SHA1 = "df14da3a2de864857d0215b34e7245c266f1706e"
# Only the exact reviewed SDK additions are tolerated in this cloud-only audit;
# the packaged-manifest report must additionally prove their direct origins.
PERMISSIONS = BASE_PERMISSIONS | set(REVIEWED_PERMISSION_ORIGINS)
REQUIRED_ASSETS = {"site/index.html", "site/android-native-bridge.js",
                   "site/android-mode.js", "site/firebase-config.js",
                   "site/android-cloud-bridge.mjs", "site/android-cloud-sync.mjs",
                   "site/android-cloud-sharing.mjs", "site/android-cloud-share-gate.mjs"}


class AuditError(RuntimeError):
    pass


def require(condition, message):
    if not condition:
        raise AuditError(message)


def digest_file(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def command(*args):
    result = subprocess.run([str(x) for x in args], capture_output=True, text=True,
                            timeout=120, check=False)
    require(result.returncode == 0, f"{Path(args[0]).name} failed ({result.returncode})")
    return result.stdout


def verify_signers(output):
    for version in (2, 3):
        require(re.search(rf"^Verified using v{version} scheme .*: true$", output, re.M),
                f"APK signature scheme v{version} missing or invalid")
    require(re.search(r"^Number of signers: 1$", output, re.M), "Expected one signer")
    for label, expected in (("SHA-256", SHA256), ("SHA-1", SHA1)):
        found = re.findall(rf"^Signer #(\d+) certificate {label} digest: ([0-9a-fA-F:]+)$", output, re.M)
        require(len(found) == 1 and found[0][0] == "1"
                and found[0][1].lower().replace(":", "") == expected,
                f"RENAX signing certificate {label} does not match")


def verify_badging(output, expected_target, version_code=2, version_name="1.0.1"):
    require(re.search(r"^package: name='" + re.escape(PACKAGE) + r"' ", output, re.M),
            "Wrong package")
    require(re.search(r"^package: .*versionCode='" + re.escape(str(version_code)) + r"' versionName='" + re.escape(version_name) + r"'(?: |$)", output, re.M), "Wrong package version")
    require("sdkVersion:'26'" in output.splitlines(), "Wrong min SDK")
    require(f"targetSdkVersion:'{expected_target}'" in output.splitlines(), "Wrong target SDK")
    require("application-debuggable" not in output, "Debuggable release")
    launchers = re.findall(r"^launchable-activity: name='([^']+)'", output, re.M)
    require(launchers == [CLOUD_LAUNCHER], "Wrong or ambiguous cloud launcher")
    permissions = set(re.findall(r"^uses-permission(?:-sdk-\d+)?: name='([^']+)'", output, re.M))
    require("android.permission.INTERNET" in permissions, "Internet permission missing")
    require(permissions <= PERMISSIONS, "Unreviewed permissions: " + ", ".join(sorted(permissions-PERMISSIONS)))
    return sorted(permissions)


def xml_flag(tree, name):
    lines = re.findall(r"^\s+A: android:" + re.escape(name) + r"\([^)]*\)=(.*)$", tree, re.M)
    return len(lines) == 1 and bool(re.fullmatch(r"\(type 0x12\)0x0", lines[0].strip()))


def verify_manifest(tree):
    for name in ("allowBackup", "usesCleartextTraffic"):
        require(xml_flag(tree, name), f"Manifest must explicitly set {name}=false")
    # Release AGP may omit debuggable=false. Reject any explicit non-false value.
    if re.search(r"^\s+A: android:debuggable\(", tree, re.M):
        require(xml_flag(tree, "debuggable"), "Manifest debuggable=true")


def inventory(root):
    require(root.is_dir(), "Prepared assets directory missing")
    files = {}
    for entry in root.rglob("*"):
        require(not entry.is_symlink(), "Symlink in prepared assets")
        if entry.is_file():
            files[entry.relative_to(root).as_posix()] = digest_file(entry)
    require(REQUIRED_ASSETS <= files.keys(), "Prepared asset set incomplete")
    return files


def verify_assets(apk, expected, reference):
    with zipfile.ZipFile(apk) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)), "Duplicate ZIP entries")
        for info in archive.infolist():
            name = info.filename
            require(not stat.S_ISLNK(info.external_attr >> 16), "ZIP symlink forbidden")
            parts = name.rstrip("/").split("/")
            require(not ("\\" in name or name.startswith("/") or ":" in name or
                         any(p in ("", ".", "..") for p in parts)), "Unsafe ZIP path")
        require("AndroidManifest.xml" in names and "classes.dex" in names, "Missing manifest or DEX")
        actual = {name[len("assets/"):]: name for name in names
                  if name.startswith("assets/") and not name.endswith("/")}
        require(set(actual) == set(expected), "Asset inventory differs from prepared build")
        for name, value in expected.items():
            digest = hashlib.sha256()
            with archive.open(actual[name]) as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                    digest.update(chunk)
            require(digest.hexdigest() == value, f"Asset digest mismatch: {name}")
        require(bool(reference), "Missing approved audio reference")
        for name, value in reference.items():
            require(expected.get("site/" + name) == value, f"Approved audio mismatch: {name}")
        require(archive.testzip() is None, "ZIP CRC check failed")
    return len(actual)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apk", type=Path, required=True)
    parser.add_argument("--prepared-assets", type=Path, required=True,
                        help="Directory containing site/ from the exact candidate build")
    parser.add_argument("--aapt2", type=Path, required=True)
    parser.add_argument("--apksigner", type=Path, required=True)
    parser.add_argument("--zipalign", type=Path, required=True)
    parser.add_argument("--target-sdk", type=int, choices=(35, 36), required=True)
    parser.add_argument("--version-code", type=int, default=2)
    parser.add_argument("--version-name", default="1.0.1")
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--manifest-report", type=Path, required=True, help="Privately reviewed packaged manifest and direct dependency provenance from this build")
    args = parser.parse_args()
    require(not args.report.exists(), "Use a fresh report path; never overwrite audit evidence")
    before = digest_file(args.apk)
    report = {"apk_sha256": before, "static_gate": "FAIL", "release_ready": False}
    try:
        verify_signers(command(args.apksigner, "verify", "--verbose", "--print-certs", args.apk))
        command(args.zipalign, "-c", "-P", "16", "4", args.apk)
        report["permissions"] = verify_badging(command(args.aapt2, "dump", "badging", args.apk), args.target_sdk, args.version_code, args.version_name)
        reviewed = json.loads(args.manifest_report.read_text(encoding='utf-8'))
        require(reviewed.get('private_candidate_gate') == 'PASS' and not reviewed_candidate_problems(reviewed), 'Private packaged-manifest provenance gate failed')
        require(report['permissions'] == reviewed['permissions'], 'Signed APK permission inventory differs from reviewed manifest')
        verify_manifest(command(args.aapt2, "dump", "xmltree", args.apk, "--file", "AndroidManifest.xml"))
        reference = json.loads(Path(__file__).with_name("reference-audio.json").read_text(encoding="utf-8"))
        report["asset_count"] = verify_assets(args.apk, inventory(args.prepared_assets), reference)
        report["approved_audio_count"] = len(reference)
        require(digest_file(args.apk) == before, "APK changed during audit")
        report["static_gate"] = "PASS"
    except (AuditError, OSError, ValueError, KeyError, TypeError, zipfile.BadZipFile, subprocess.TimeoutExpired) as error:
        report["failure"] = str(error)
    report["remaining_gates"] = ["source and dependency review", "native cloud integration and attestation",
        "CI for exact candidate source", "physical Samsung S23 tests on this APK", "independent final audit"]
    with args.report.open("x", encoding="utf-8") as stream:
        stream.write(json.dumps(report, indent=2) + "\n")
    print("Signed APK static gate:", report["static_gate"], "— not a release approval")
    return 0 if report["static_gate"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
