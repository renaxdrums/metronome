import json
import unittest
from inspect_cloud_manifest import inspect, dependency_provenance, reviewed_candidate_problems

FIXTURE = '''<manifest xmlns:android="http://schemas.android.com/apk/res/android"
package="com.renaxdrums.metronome">
<uses-permission android:name="android.permission.INTERNET"/>
<uses-permission android:name="android.permission.EXAMPLE"/>
<application android:name=".cloud.CloudApplication" android:allowBackup="false"
android:usesCleartextTraffic="false">
<meta-data android:name="example-key" android:value="SENSITIVE_TEST_MARKER"/>
<activity android:name=".cloud.CloudMainActivity" android:exported="true">
<intent-filter><action android:name="android.intent.action.MAIN"/>
<category android:name="android.intent.category.LAUNCHER"/></intent-filter>
</activity>
<activity android:name="example.DependencyActivity" android:exported="true">
<intent-filter><action android:name="example.ACTION"/>
<data android:scheme="test" android:host="SENSITIVE_TEST_MARKER"/></intent-filter>
</activity>
<provider android:name="example.InternalProvider" android:exported="false"/>
</application></manifest>'''


REVIEWED_CI_INVENTORY = json.loads(r'''
{
  "structural_gate": "PASS",
  "permissions": [
    "android.permission.ACCESS_NETWORK_STATE",
    "android.permission.INTERNET",
    "android.permission.USE_BIOMETRIC",
    "android.permission.USE_FINGERPRINT",
    "com.google.android.providers.gsf.permission.READ_GSERVICES",
    "com.renaxdrums.metronome.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"
  ],
  "permission_declarations": [
    {
      "name": "com.renaxdrums.metronome.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION",
      "protection_level": "signature"
    }
  ],
  "exported_components_requiring_review": [
    {
      "kind": "activity",
      "name": "com.google.firebase.auth.internal.GenericIdpActivity",
      "exported": "true",
      "enabled": null,
      "permission": null,
      "read_permission": null,
      "write_permission": null,
      "grant_uri_permissions": null,
      "filters": [
        {
          "actions": [
            "android.intent.action.VIEW"
          ],
          "categories": [
            "android.intent.category.BROWSABLE",
            "android.intent.category.DEFAULT"
          ],
          "data_attributes": [
            "host",
            "path",
            "scheme"
          ]
        }
      ]
    },
    {
      "kind": "activity",
      "name": "com.google.firebase.auth.internal.RecaptchaActivity",
      "exported": "true",
      "enabled": null,
      "permission": null,
      "read_permission": null,
      "write_permission": null,
      "grant_uri_permissions": null,
      "filters": [
        {
          "actions": [
            "android.intent.action.VIEW"
          ],
          "categories": [
            "android.intent.category.BROWSABLE",
            "android.intent.category.DEFAULT"
          ],
          "data_attributes": [
            "host",
            "path",
            "scheme"
          ]
        }
      ]
    },
    {
      "kind": "service",
      "name": "com.google.android.gms.auth.api.signin.RevocationBoundService",
      "exported": "true",
      "enabled": null,
      "permission": "com.google.android.gms.auth.api.signin.permission.REVOCATION_NOTIFICATION",
      "read_permission": null,
      "write_permission": null,
      "grant_uri_permissions": null,
      "filters": []
    },
    {
      "kind": "receiver",
      "name": "androidx.profileinstaller.ProfileInstallReceiver",
      "exported": "true",
      "enabled": "true",
      "permission": "android.permission.DUMP",
      "read_permission": null,
      "write_permission": null,
      "grant_uri_permissions": null,
      "filters": [
        {
          "actions": [
            "androidx.profileinstaller.action.INSTALL_PROFILE"
          ],
          "categories": [],
          "data_attributes": []
        },
        {
          "actions": [
            "androidx.profileinstaller.action.SKIP_FILE"
          ],
          "categories": [],
          "data_attributes": []
        },
        {
          "actions": [
            "androidx.profileinstaller.action.SAVE_PROFILE"
          ],
          "categories": [],
          "data_attributes": []
        },
        {
          "actions": [
            "androidx.profileinstaller.action.BENCHMARK_OPERATION"
          ],
          "categories": [],
          "data_attributes": []
        }
      ]
    }
  ],
  "dependency_provenance": {
    "activity#com.google.firebase.auth.internal.GenericIdpActivity": [
      "com.google.firebase:firebase-auth:25.0.0"
    ],
    "activity#com.google.firebase.auth.internal.RecaptchaActivity": [
      "com.google.firebase:firebase-auth:25.0.0"
    ],
    "receiver#androidx.profileinstaller.ProfileInstallReceiver": [
      "androidx.profileinstaller:profileinstaller:1.3.0"
    ],
    "service#com.google.android.gms.auth.api.signin.RevocationBoundService": [
      "com.google.android.gms:play-services-auth:21.1.1"
    ],
    "uses-permission#android.permission.USE_BIOMETRIC": [
      "androidx.biometric:biometric:1.1.0"
    ],
    "uses-permission#android.permission.USE_FINGERPRINT": [
      "androidx.biometric:biometric:1.1.0"
    ],
    "uses-permission#com.google.android.providers.gsf.permission.READ_GSERVICES": [
      "com.google.android.recaptcha:recaptcha:18.6.1"
    ]
  }
}
''')


class ManifestTests(unittest.TestCase):
    def check(self, text=FIXTURE):
        return inspect(text.encode())

    def test_inventory_and_no_metadata(self):
        actual = self.check()
        self.assertEqual(actual['structural_gate'], 'PASS')
        self.assertFalse(actual['release_ready'])
        self.assertTrue(actual['manual_review_required'])
        self.assertEqual(actual['permissions_requiring_review'], ['android.permission.EXAMPLE'])
        self.assertEqual(actual['exported_components_requiring_review'][0]['name'], 'example.DependencyActivity')
        self.assertNotIn('SENSITIVE_TEST_MARKER', json.dumps(actual))

    def test_provenance_only_emits_coordinates_from_selected_nodes(self):
        report = """uses-permission#android.permission.EXAMPLE
ADDED from [example.group:example-sdk:1.2.3] /private/SECRET/AndroidManifest.xml:1:1
    android:name
        ADDED from [unrelated:attribute:1] /private/SECRET/AndroidManifest.xml:1:1
activity#example.DependencyActivity
ADDED from [example.group:activity-sdk:2.3.4] /private/SECRET/AndroidManifest.xml:1:1
REJECTED from [other:rejected:9] /private/SECRET/AndroidManifest.xml:1:1
meta-data#SECRET
ADDED from [other:metadata:1] /private/SECRET/AndroidManifest.xml:1:1
"""
        actual = dependency_provenance(report, self.check())
        self.assertEqual(actual['uses-permission#android.permission.EXAMPLE'], ['example.group:example-sdk:1.2.3'])
        self.assertEqual(actual['activity#example.DependencyActivity'], ['example.group:activity-sdk:2.3.4'])
        self.assertNotIn('SECRET', json.dumps(actual))
        self.assertNotIn('rejected', json.dumps(actual))

    def test_exact_observed_sdk_inventory_passes_private_candidate_gate(self):
        self.assertEqual(reviewed_candidate_problems(REVIEWED_CI_INVENTORY), [])

    def test_private_candidate_rejects_drift(self):
        from copy import deepcopy
        def changed(mutator):
            inventory = deepcopy(REVIEWED_CI_INVENTORY)
            mutator(inventory)
            return inventory
        mutations = [
            lambda r: r['permissions'].append('android.permission.RECORD_AUDIO'),
            lambda r: r['dependency_provenance'].clear(),
            lambda r: r['dependency_provenance'].__setitem__('uses-permission#android.permission.USE_BIOMETRIC', ['androidx.biometric:biometric:1.2.0']),
            lambda r: r['permission_declarations'][0].__setitem__('protection_level', 'normal'),
            lambda r: r['exported_components_requiring_review'][2].__setitem__('permission', None),
            lambda r: r['exported_components_requiring_review'][0]['filters'][0]['actions'].append('example.EXTRA'),
            lambda r: r['exported_components_requiring_review'].append(r['exported_components_requiring_review'][0]),
        ]
        for mutate in mutations:
            with self.subTest(mutation=mutate):
                self.assertTrue(reviewed_candidate_problems(changed(mutate)))

    def test_bad_flags(self):
        for value in ('android:allowBackup="false"', 'android:usesCleartextTraffic="false"'):
            with self.subTest(value=value):
                self.assertEqual(self.check(FIXTURE.replace(value, value.replace('false','true')))['structural_gate'], 'FAIL')
        self.assertEqual(self.check(FIXTURE.replace('android:allowBackup=', 'android:debuggable='))['structural_gate'], 'FAIL')

    def test_missing_export(self):
        self.assertEqual(self.check(FIXTURE.replace(' android:exported="true"', '', 1))['structural_gate'], 'FAIL')

    def test_wrong_launcher(self):
        self.assertEqual(self.check(FIXTURE.replace('CloudMainActivity', 'MainActivity'))['structural_gate'], 'FAIL')

    def test_wrong_app(self):
        self.assertEqual(self.check(FIXTURE.replace('CloudApplication', 'Application'))['structural_gate'], 'FAIL')

    def test_wrong_package(self):
        self.assertEqual(self.check(FIXTURE.replace('com.renaxdrums.metronome','com.example'))['structural_gate'], 'FAIL')


if __name__ == '__main__':
    unittest.main()
