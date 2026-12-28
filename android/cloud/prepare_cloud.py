"""Prepare the isolated Android SDK build from the approved legacy inputs.

No keys, cloud credentials, signing, production calls, or tracked files are
written. The HTML/worker adaptation is intentionally the same as native QA.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

CLOUD = Path(__file__).resolve().parent
ANDROID = CLOUD.parent
ROOT = ANDROID.parent
LEGACY = ANDROID / 'app/src/main'
OUTPUT = CLOUD / 'build/generated/renax/main'
NAMESPACE = 'http://schemas.android.com/apk/res/android'
ANDROID_ATTR = '{' + NAMESPACE + '}'
ET.register_namespace('android', NAMESPACE)

NULL_FIREBASE_CONFIG = (
    'export const firebaseConfig=null;\n'
    'export const providers={email:false,google:false};\n'
    'export const appCheckSiteKey=null;\n'
    'export const emulator=null;\n'
    'export const cloudWriteBudgetEnabled=false;\n'
)


class BuildError(RuntimeError):
    pass


CI_KEY = 'CI_ONLY_INVALID_API_KEY_NEVER_USE'


def check_config_mode(data: dict, compile_only: bool) -> None:
    # A fixture must never be accepted for an APK candidate; conversely a CI
    # compile must not accidentally pick up a real configuration.
    marker = data.get('renax_ci_compile_only') is True
    keys = [key.get('current_key') for client in data.get('client', [])
            if isinstance(client, dict) for key in client.get('api_key', [])
            if isinstance(key, dict)]
    if compile_only:
        if not marker or keys != [CI_KEY]:
            raise BuildError('Compile-only mode requires the synthetic CI config.')
    elif marker or CI_KEY in keys:
        raise BuildError('A CI compile fixture cannot be used for a release build.')


def verify_config(cloud: Path = CLOUD, compile_only: bool = False) -> None:
    # Google Services recognizes higher-priority variant-specific files. Reject
    # them rather than allow the validated root file to be silently overridden.
    for directory, subdirs, files in os.walk(cloud):
        subdirs[:] = [item for item in subdirs if item not in ('build', '.gradle')]
        if Path(directory) != cloud and 'google-services.json' in files:
            raise BuildError('A variant-specific Google Services config is forbidden.')
    config = cloud / 'google-services.json'
    if config.is_symlink() or not config.is_file():
        raise BuildError('An actual local cloud/google-services.json is required.')
    # Reuse the preflight already covered by its dedicated test suite.
    sys.path.insert(0, str(ANDROID))
    from firebase_preflight import ConfigError, load_config, validate_config
    try:
        data = load_config(config)
        validate_config(data)
        check_config_mode(data, compile_only)
    except ConfigError as exc:
        # The preflight deliberately emits only fixed, non-sensitive messages.
        raise BuildError(str(exc)) from None
    finally:
        sys.path.pop(0)


def manifest_for_sdk(source: Path, destination: Path, target: int) -> None:
    if target not in (35, 36):
        raise BuildError('Unsupported target API.')
    manifest = ET.parse(source)
    root = manifest.getroot()
    sdk = root.find('uses-sdk')
    app = root.find('application')
    if (
        root.tag != 'manifest' or root.get('package') != 'com.renaxdrums.metronome'
        or root.get(ANDROID_ATTR + 'versionCode') != '2'
        or root.get(ANDROID_ATTR + 'versionName') != '1.0.1'
        or sdk is None or sdk.get(ANDROID_ATTR + 'minSdkVersion') != '26'
        or sdk.get(ANDROID_ATTR + 'targetSdkVersion') != '35'
        or app is None or app.get(ANDROID_ATTR + 'name') is not None
    ):
        raise BuildError('Legacy manifest identity changed; review Gradle identity first.')
    if set(sdk.attrib) != {ANDROID_ATTR + 'minSdkVersion', ANDROID_ATTR + 'targetSdkVersion'} or len(sdk):
        raise BuildError('Legacy SDK policy changed; review Gradle configuration first.')
    # AGP owns namespace, package/version and uses-sdk in the merged manifest.
    for attribute in ('package', ANDROID_ATTR + 'versionCode', ANDROID_ATTR + 'versionName'):
        del root.attrib[attribute]
    root.remove(sdk)
    # The legacy package explicitly disables debugging. AGP must own the
    # generated attribute instead: lint rejects hardcoded debug mode in a
    # source manifest. Keep the release build type debuggable=false and
    # independently check the final merged and signed manifests.
    if app.get(ANDROID_ATTR + 'debuggable') != 'false':
        raise BuildError('Legacy debug policy changed; review Gradle identity first.')
    del app.attrib[ANDROID_ATTR + 'debuggable']
    # CloudApplication is compiled only in this project. It installs App Check
    # before any account operation, while the legacy manifest remains unchanged.
    app.set(ANDROID_ATTR + 'name', 'com.renaxdrums.metronome.cloud.CloudApplication')
    activities = app.findall('activity')
    if len(activities) != 1 or activities[0].get(ANDROID_ATTR + 'name') != '.MainActivity':
        raise BuildError('Legacy launcher identity changed; review cloud activity first.')
    activity = activities[0]
    if activity.get(ANDROID_ATTR + 'exported') != 'true':
        raise BuildError('Legacy launcher export policy changed.')
    activity.set(ANDROID_ATTR + 'name', 'com.renaxdrums.metronome.cloud.CloudMainActivity')

    manifest.write(destination, encoding='utf-8', xml_declaration=True)


def remove_build_marker(site: Path) -> None:
    # The static-release builder creates this guard for dist/site replacement.
    # It is build metadata, not an app asset; Android packaging may omit dotfiles.
    # Remove only the reviewed marker from the temporary Android copy.
    marker = site / '.renax-built'
    if marker.is_symlink() or not marker.is_file() or marker.read_bytes() != b'Generated static release\n':
        raise BuildError('Missing or changed static-release build marker.')
    marker.unlink()


def adapt_site(site: Path, legacy_web: Path, cloud_web: Path) -> None:
    index = site / 'index.html'
    html = index.read_text(encoding='utf-8')
    html, removed = re.subn(r'<script[^>]+src="offline-cache\.js[^" ]*"[^>]*></script>', '', html)
    if removed != 1 or html.count('</body>') != 1:
        raise BuildError('Expected exactly one offline-cache script and body end.')
    if html.count('</head>') != 1:
        raise BuildError('Expected exactly one head end.')
    # The listener is initialized before the page-finished native handshake.
    # This module is present only in the isolated SDK build.
    html = html.replace('</head>', '<script type="module" src="android-cloud-bridge.mjs"></script></head>')
    index.write_text(html.replace('</body>', '<script src="android-mode.js"></script></body>'), encoding='utf-8')
    shutil.copyfile(cloud_web / 'android-cloud-bridge.mjs', site / 'android-cloud-bridge.mjs')
    shutil.copyfile(cloud_web / 'android-cloud-mode.js', site / 'android-mode.js')
    # Preserve the export implementation. Only its external account shortcut
    # changes, and only while a settled native account bridge is available.
    export_bridge = (legacy_web / 'native-bridge.js').read_text(encoding='utf-8')
    account_shortcut = "if (target.closest('#directAccountBtn')) {"
    if export_bridge.count(account_shortcut) != 1:
        raise BuildError('Legacy account shortcut changed; review cloud adaptation.')
    export_bridge = export_bridge.replace(account_shortcut,
        "if (target.closest('#directAccountBtn') && window.__renaxCloudAccountReady !== true) {")
    (site / 'android-native-bridge.js').write_text(export_bridge, encoding='utf-8')
    # Native Firebase SDKs must never fall back to the Web SDK in the WebView.
    (site / 'firebase-config.js').write_text(NULL_FIREBASE_CONFIG, encoding='utf-8')


def validate_audio(site: Path, reference_file: Path) -> int:
    reference = json.loads(reference_file.read_text(encoding='utf-8'))
    if not isinstance(reference, dict) or not reference:
        raise BuildError('Missing approved reference audio manifest.')
    for relative, expected in reference.items():
        asset = site / relative
        if not asset.is_file() or hashlib.sha256(asset.read_bytes()).hexdigest() != expected:
            raise BuildError('Approved audio changed: ' + relative)
    return len(reference)


def prepare(target: int) -> None:
    subprocess.run(['node', 'tools/build-production.cjs', '--android'], cwd=ROOT, check=True)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='prepare-', dir=OUTPUT.parent) as temp:
        stage = Path(temp) / 'main'
        stage.mkdir()
        site = stage / 'assets/site'
        shutil.copytree(ROOT / 'dist/site', site)
        remove_build_marker(site)
        adapt_site(site, LEGACY / 'web', CLOUD / 'web')
        from adapt_account import AccountBuildError, native_account_assets
        try:
            native_account_assets(ROOT, site)
        except AccountBuildError as exc:
            raise BuildError(str(exc)) from None
        # Reuse the exact worker adaptation rather than implement a second
        # variation. Pass the path via env to avoid interpolating shell syntax.
        subprocess.run([
            'pwsh', '-NoProfile', '-NonInteractive', '-Command',
            ". './android/prepare-web-assets.ps1'; Prepare-AndroidWorker $env:RENAX_CLOUD_SITE",
        ], cwd=ROOT, env={**os.environ, 'RENAX_CLOUD_SITE': str(site)}, check=True)
        count = validate_audio(site, ANDROID / 'qa/reference-audio.json')
        drawable = stage / 'res/drawable'
        drawable.mkdir(parents=True)
        shutil.copyfile(ROOT / 'assets/icons/icon-512.png', drawable / 'ic_launcher.png')
        manifest_for_sdk(LEGACY / 'AndroidManifest.xml', stage / 'AndroidManifest.xml', target)
        if OUTPUT.is_symlink():
            raise BuildError('Unexpected generated output symlink.')
        if OUTPUT.exists():
            shutil.rmtree(OUTPUT)
        stage.rename(OUTPUT)
    print(f'Cloud SDK inputs prepared; {count} approved audio hashes identical.')


def main(args: list[str]) -> int:
    compile_only = args[-1:] == ['--ci-compile-only']
    if compile_only:
        args = args[:-1]
    if args not in (['verify'], ['prepare', '35'], ['prepare', '36']):
        print('Usage: python prepare_cloud.py verify | prepare 35 | prepare 36 [--ci-compile-only]', file=sys.stderr)
        return 2
    try:
        verify_config(compile_only=compile_only)
        if args[0] == 'verify':
            print('Cloud configuration accepted by offline preflight; signature and attestation remain untested.')
        else:
            prepare(int(args[1]))
    except BuildError as exc:
        print('Cloud build rejected: ' + str(exc), file=sys.stderr)
        return 1
    except (OSError, ValueError, ET.ParseError, subprocess.CalledProcessError):
        print('Cloud build preparation failed. Check the build tools and local inputs.', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
