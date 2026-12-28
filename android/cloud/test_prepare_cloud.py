"""Offline build-input checks. No SDK, real credentials or network needed."""
from pathlib import Path
import hashlib
import json
import tempfile
import unittest
import xml.etree.ElementTree as ET

import prepare_cloud as build
from adapt_account import AccountBuildError, adapt_native_track_sharing, adapt_native_tool_navigation, native_account_assets, stamped_core_url


MANIFEST = '''<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.renaxdrums.metronome" android:versionCode="2" android:versionName="1.0.1">
  <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35"/>
  <uses-permission android:name="android.permission.INTERNET"/>
  <application android:allowBackup="false" android:usesCleartextTraffic="false" android:debuggable="false">
    <activity android:name=".MainActivity" android:exported="true"/>
  </application>
</manifest>'''


class CloudPreparationTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def write(self, name, data):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(data, encoding='utf-8')
        return path

    def test_generated_static_import_compact_and_readable(self):
        target = './sync-core.js?v=0123456789ab'
        for code in (f'import*as core from"{target}";import*as other from"./other.js";',
                     f"import * as core from '{target}';\n"):
            self.assertEqual(stamped_core_url(code, dynamic=False), target)

    def test_generated_dynamic_import_compact_and_readable(self):
        target = './sync-core.js?v=0123456789ab'
        for code in (f'let core=null;const ready=import("{target}").then(m=>m);',
                     f"const ready = import( '{target}' ).then(m => m);"):
            self.assertEqual(stamped_core_url(code, dynamic=True), target)

    def test_generated_core_import_rejects_missing_invalid_or_duplicate(self):
        for dynamic, valid in (
            (False, 'import*as core from"./sync-core.js?v=0123456789ab";'),
            (True, 'const ready=import("./sync-core.js?v=0123456789ab");'),
        ):
            for code in ('', valid.replace('0123456789ab', 'unstamped'),
                         valid.replace('./sync-core.js', './other.js'), valid + valid):
                with self.subTest(dynamic=dynamic, code=code):
                    with self.assertRaises(AccountBuildError):
                        stamped_core_url(code, dynamic=dynamic)

    def write_track_fixture(self):
        return self.write('site/songs-index2.js', """if(p.id.startsWith("shared_")&&songView==="playlist")el("p","Playlist partagée · lecture seule. Les mises à jour du créateur sont reçues automatiquement.",localProfiles,"song-note");
if(songView==="playlist"&&!p.id.startsWith("shared_")){const share=button("",playlistHeading,()=>window.RENAX_PLAYLIST_SHARING?.share(p.id));share.className="btn playlist-share-button";share.setAttribute("aria-label","Partager la playlist "+p.name);share.title="Partager la playlist";}
if(control.matches(".song-back,.song-open,.song-direct-play,.song-block-play,#songNextSection"))return;""")

    def test_track_readonly_share_control_and_manual_update_message(self):
        path = self.write_track_fixture()
        adapt_native_track_sharing(self.root/'site')
        actual = path.read_text(encoding='utf-8')
        self.assertIn("if(songView==='playlist'){", actual)
        self.assertIn("#songNextSection,.playlist-share-button", actual)
        self.assertIn("Options de partage de la playlist ", actual)
        self.assertIn("Actualise-la dans les options de partage.", actual)
        self.assertNotIn("reçues automatiquement", actual)
        with self.assertRaises(AccountBuildError):
            adapt_native_track_sharing(self.root/'site')

    def write_tool_fixture(self):
        self.write('site/index.html', '<a id="toolSwitchLink" href="?tool=tuner">Accordeur</a>')
        self.write('site/navigation-history.js', 'function restore(state){window.RENAX_TOOLS?.show(state.tool||"metronome",{notify:false});}')
        return self.write('site/musician-tools.mjs', """import{createTuner}from"./tuner-ui.mjs?v=0123456789ab";function url(tool){const result=new URL(location.href);result.searchParams.set("tool",tool);return result.pathname+result.search+result.hash;}function show(tool){return tool;}""")

    def test_native_tool_history_uses_exact_document_without_changing_other_code(self):
        path = self.write_tool_fixture()
        original = path.read_text(encoding='utf-8')
        adapt_native_tool_navigation(self.root/'site')
        actual = path.read_text(encoding='utf-8')
        self.assertEqual(actual,original.replace('function url(tool){const result=new URL(location.href);result.searchParams.set("tool",tool);return result.pathname+result.search+result.hash;}', "function url(tool){return '/app/index.html';}"))
        self.assertIn("document.documentElement.dataset.tool=state.tool==='tuner'",
                      (self.root/'site/navigation-history.js').read_text(encoding='utf-8'))
        self.assertIn('href="/app/index.html"', (self.root/'site/index.html').read_text(encoding='utf-8'))

        with self.assertRaises(AccountBuildError):
            adapt_native_tool_navigation(self.root/'site')

    def test_native_tool_history_accepts_esbuild_terminal_semicolon_elision(self):
        path = self.write_tool_fixture()
        original = path.read_text(encoding='utf-8').replace('result.hash;}', 'result.hash}')
        path.write_text(original, encoding='utf-8')
        adapt_native_tool_navigation(self.root/'site')
        self.assertIn("function url(tool){return '/app/index.html';}", path.read_text(encoding='utf-8'))

    def test_native_account_adaptation_with_reviewed_sources_and_compact_imports(self):
        repository = Path(__file__).resolve().parents[2]
        site = self.root / 'site'
        target = './sync-core.js?v=0123456789ab'
        self.write('site/cloud-backup.js', f'import*as core from"{target}";')
        self.write('site/local-backup.js', f'const ready=import("{target}").then(m=>m);')
        share_core = './playlist-sharing-core.mjs?v=abcdef012345'
        self.write('site/playlist-sharing.js', f'import{{SHARE_ID_PATTERN}}from"{share_core}";')
        self.write_track_fixture()
        self.write_tool_fixture()

        native_account_assets(repository, site)
        self.assertIn(f"import * as core from '{target}';",
                      (site/'cloud-backup.js').read_text(encoding='utf-8'))
        self.assertIn(f"import('{target}')",
                      (site/'local-backup.js').read_text(encoding='utf-8'))
        self.assertIn(f"from '{share_core}';",
                      (site/'playlist-sharing.js').read_text(encoding='utf-8'))
        self.assertIn('RENAX_NATIVE_SHARE_SESSION',
                      (site/'cloud-backup.js').read_text(encoding='utf-8'))
        for filename in ('android-cloud-share-gate.mjs','android-cloud-sharing.mjs'):
            self.assertTrue((site/filename).is_file())

        self.write('site/local-backup.js', 'const ready=import("./sync-core.js?v=aaaaaaaaaaaa");')
        with self.assertRaisesRegex(AccountBuildError, 'disagree'):
            native_account_assets(repository, site)

    def test_manifest_changes_only_owned_fields_and_application(self):
        source = self.write('legacy.xml', MANIFEST)
        for target in (35, 36):
            with self.subTest(target=target):
                destination = self.root / 'cloud.xml'
                build.manifest_for_sdk(source, destination, target)
                original = ET.parse(source).getroot()
                expected = ET.parse(source).getroot()
                for name in ('package', build.ANDROID_ATTR+'versionCode', build.ANDROID_ATTR+'versionName'):
                    del expected.attrib[name]
                expected.remove(expected.find('uses-sdk'))
                del expected.find('application').attrib[build.ANDROID_ATTR+'debuggable']
                expected.find('application').set(build.ANDROID_ATTR+'name', 'com.renaxdrums.metronome.cloud.CloudApplication')
                expected.find('application/activity').set(build.ANDROID_ATTR+'name', 'com.renaxdrums.metronome.cloud.CloudMainActivity')
                actual = ET.parse(destination).getroot()
                self.assertEqual(ET.tostring(actual), ET.tostring(expected))
                self.assertEqual(ET.tostring(ET.parse(source).getroot()), ET.tostring(original))

    def test_reject_legacy_debug_policy_change(self):
        for changed in (MANIFEST.replace('android:debuggable="false"', 'android:debuggable="true"'),
                        MANIFEST.replace(' android:debuggable="false"', '')):
            with self.subTest(changed=changed):
                source = self.write('legacy.xml', changed)
                with self.assertRaisesRegex(build.BuildError, 'debug policy'):
                    build.manifest_for_sdk(source, self.root/'cloud.xml', 35)

    def test_reject_manifest_identity_change(self):
        source = self.write('legacy.xml', MANIFEST.replace('versionCode="2"', 'versionCode="3"'))
        with self.assertRaises(build.BuildError):
            build.manifest_for_sdk(source, self.root/'cloud.xml', 35)

    def test_reject_launcher_identity_change(self):
        source = self.write('legacy.xml', MANIFEST.replace('.MainActivity', '.OtherActivity'))
        with self.assertRaises(build.BuildError):
            build.manifest_for_sdk(source, self.root/'cloud.xml', 35)

    def test_reject_unsupported_target(self):
        source = self.write('legacy.xml', MANIFEST)
        with self.assertRaises(build.BuildError):
            build.manifest_for_sdk(source, self.root/'cloud.xml', 34)

    def test_reject_extra_sdk_policy(self):
        source = self.write('legacy.xml', MANIFEST.replace('android:targetSdkVersion="35"', 'android:targetSdkVersion="35" android:maxSdkVersion="36"'))
        with self.assertRaises(build.BuildError):
            build.manifest_for_sdk(source, self.root/'cloud.xml', 35)

    def test_webview_retains_local_mode_and_no_web_firebase(self):
        self.write('site/index.html', '<html><head></head><body><script src="offline-cache.js?v=abc"></script></body></html>')
        self.write('site/firebase-config.js', 'old cloud options')
        self.write('legacy/local-mode.js', 'local mode')
        self.write('legacy/native-bridge.js', "if (target.closest('#directAccountBtn')) { external(); }")
        self.write('cloud/android-cloud-bridge.mjs', 'cloud transport')
        self.write('cloud/android-cloud-mode.js', 'cloud mode')
        build.adapt_site(self.root/'site', self.root/'legacy', self.root/'cloud')
        self.assertNotIn('offline-cache', (self.root/'site/index.html').read_text())
        self.assertIn('<script src="android-mode.js"></script>', (self.root/'site/index.html').read_text())
        self.assertIn('<script type="module" src="android-cloud-bridge.mjs"></script></head>', (self.root/'site/index.html').read_text())
        self.assertEqual('cloud transport', (self.root/'site/android-cloud-bridge.mjs').read_text())
        self.assertEqual('cloud mode', (self.root/'site/android-mode.js').read_text())
        self.assertIn("&& window.__renaxCloudAccountReady !== true", (self.root/'site/android-native-bridge.js').read_text())
        self.assertEqual("if (target.closest('#directAccountBtn')) { external(); }", (self.root/'legacy/native-bridge.js').read_text())
        self.assertEqual(build.NULL_FIREBASE_CONFIG, (self.root/'site/firebase-config.js').read_text())

    def test_reject_missing_or_duplicate_offline_cache(self):
        for scripts in ('', '<script src="offline-cache.js"></script>'*2):
            self.write('site/index.html', '<body>'+scripts+'</body>')
            with self.assertRaises(build.BuildError):
                build.adapt_site(self.root/'site', self.root/'legacy', self.root/'cloud')

    def test_remove_build_marker_only_from_android_copy(self):
        import shutil
        original = self.write('dist/site/.renax-built', 'Generated static release\n')
        self.write('dist/site/.unrelated', 'must remain visible to strict audit')
        site = self.root / 'android-copy'
        shutil.copytree(original.parent, site)
        build.remove_build_marker(site)
        self.assertTrue(original.is_file())
        self.assertFalse((site / '.renax-built').exists())
        self.assertTrue((site / '.unrelated').is_file())
        with self.assertRaises(build.BuildError):
            build.remove_build_marker(site)
        (site / '.renax-built').write_text('unexpected', encoding='utf-8')
        with self.assertRaises(build.BuildError):
            build.remove_build_marker(site)
        self.assertEqual('unexpected', (site / '.renax-built').read_text(encoding='utf-8'))

    def test_audio_hash_gate(self):
        approved = self.write('site/assets/tone.wav', 'synthetic fixture')
        digest = hashlib.sha256(approved.read_bytes()).hexdigest()
        reference = self.write('approved.json', json.dumps({'assets/tone.wav':digest}))
        self.assertEqual(1, build.validate_audio(self.root/'site', reference))
        approved.write_bytes(b'changed')
        with self.assertRaises(build.BuildError):
            build.validate_audio(self.root/'site', reference)
        approved.unlink()
        with self.assertRaises(build.BuildError):
            build.validate_audio(self.root/'site', reference)

    def test_empty_audio_reference_rejected(self):
        with self.assertRaises(build.BuildError):
            build.validate_audio(self.root/'site', self.write('empty.json', '{}'))

    def test_ci_fixture_cannot_be_used_for_release(self):
        data = {'renax_ci_compile_only': True, 'client':[{'api_key':[{'current_key':build.CI_KEY}]}]}
        build.check_config_mode(data, True)
        with self.assertRaises(build.BuildError):
            build.check_config_mode(data, False)
        del data['renax_ci_compile_only']
        with self.assertRaises(build.BuildError):
            build.check_config_mode(data, False)

    def test_ci_mode_refuses_other_config(self):
        data = {'client':[{'api_key':[{'current_key':'different-synthetic-value'}]}]}
        build.check_config_mode(data, False)
        with self.assertRaises(build.BuildError):
            build.check_config_mode(data, True)

    def test_missing_config_rejected(self):
        with self.assertRaisesRegex(build.BuildError, 'actual local'):
            build.verify_config(self.root)

    def test_variant_specific_config_rejected_before_root_config(self):
        self.write('src/release/google-services.json', '{}')
        self.write('google-services.json', '{}')
        with self.assertRaisesRegex(build.BuildError, 'variant-specific'):
            build.verify_config(self.root)


if __name__ == '__main__':
    unittest.main()
