"""Inspect a final AGP merged/packaged XML manifest without leaking metadata.

This is a pre-sign structural check and inventory, NOT proof about the final
signed APK, review of exported SDK components, or release approval.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path
import xml.etree.ElementTree as ET

PACKAGE = 'com.renaxdrums.metronome'
CLOUD_APP = PACKAGE + '.cloud.CloudApplication'
CLOUD_LAUNCHER = PACKAGE + '.cloud.CloudMainActivity'
ANDROID = '{http://schemas.android.com/apk/res/android}'
BASE_PERMISSIONS = {
    'android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.WAKE_LOCK', PACKAGE + '.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
}
COMPONENTS = {'activity', 'activity-alias', 'service', 'receiver', 'provider'}
# Direct origin observed in the real AGP merge on a33ab9d3, not an open-ended
# permission allowlist. These are allowed for a PRIVATE cloud candidate only.
# Retain the SDK callbacks; their end-to-end security is a separate release gate.
REVIEWED_PERMISSION_ORIGINS = {
    'android.permission.USE_BIOMETRIC': ['androidx.biometric:biometric:1.1.0'],
    'android.permission.USE_FINGERPRINT': ['androidx.biometric:biometric:1.1.0'],
    'com.google.android.providers.gsf.permission.READ_GSERVICES': ['com.google.android.recaptcha:recaptcha:18.6.1'],
}
REVIEWED_EXPORT_ORIGINS = {
    'activity#com.google.firebase.auth.internal.GenericIdpActivity': ['com.google.firebase:firebase-auth:25.0.0'],
    'activity#com.google.firebase.auth.internal.RecaptchaActivity': ['com.google.firebase:firebase-auth:25.0.0'],
    'service#com.google.android.gms.auth.api.signin.RevocationBoundService': ['com.google.android.gms:play-services-auth:21.1.1'],
    'receiver#androidx.profileinstaller.ProfileInstallReceiver': ['androidx.profileinstaller:profileinstaller:1.3.0'],
}


def reviewed_candidate_problems(inventory):
    """Fail closed on any additional declaration, origin or export shape."""
    problems = []
    provenance = inventory.get('dependency_provenance', {})
    if inventory.get('structural_gate') != 'PASS':
        problems.append('Manifest structural gate failed.')
    extra = set(inventory.get('permissions', [])) - BASE_PERMISSIONS
    if extra != set(REVIEWED_PERMISSION_ORIGINS):
        problems.append('Unexpected or missing SDK permission set.')
    for name in extra:
        if name not in REVIEWED_PERMISSION_ORIGINS or provenance.get('uses-permission#' + name) != REVIEWED_PERMISSION_ORIGINS[name]:
            problems.append('Unreviewed permission origin: ' + name)
    expected_declarations = [{'name': PACKAGE + '.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION', 'protection_level': 'signature'}]
    if inventory.get('permission_declarations') != expected_declarations:
        problems.append('Custom permission declaration changed.')
    exports = inventory.get('exported_components_requiring_review', [])
    keys = [item['kind'] + '#' + item['name'] for item in exports]
    if len(keys) != len(REVIEWED_EXPORT_ORIGINS) or set(keys) != set(REVIEWED_EXPORT_ORIGINS):
        problems.append('Unexpected or missing exported SDK component.')
    for key, item in zip(keys, exports):
        if key not in REVIEWED_EXPORT_ORIGINS or provenance.get(key) != REVIEWED_EXPORT_ORIGINS[key]:
            problems.append('Unreviewed exported component origin: ' + key)
            continue
        if item['exported'] != 'true' or any(item[k] is not None for k in ('read_permission', 'write_permission', 'grant_uri_permissions')):
            problems.append('Unexpected component exposure: ' + key)
        filters = item['filters']
        if key.startswith('activity#'):
            expected = [{'actions': ['android.intent.action.VIEW'], 'categories': ['android.intent.category.BROWSABLE', 'android.intent.category.DEFAULT'], 'data_attributes': ['host', 'path', 'scheme']}]
            valid = item['permission'] is None and item['enabled'] is None and filters == expected
        elif key.startswith('service#'):
            valid = item['permission'] == 'com.google.android.gms.auth.api.signin.permission.REVOCATION_NOTIFICATION' and item['enabled'] is None and not filters
        else:
            expected = [{'actions': ['androidx.profileinstaller.action.' + action], 'categories': [], 'data_attributes': []}
                        for action in ('INSTALL_PROFILE', 'SKIP_FILE', 'SAVE_PROFILE', 'BENCHMARK_OPERATION')]
            valid = item['permission'] == 'android.permission.DUMP' and item['enabled'] == 'true' and filters == expected
        if not valid:
            problems.append('Exported component contract changed: ' + key)
    return problems



def value(element, name):
    return element.get(ANDROID + name)


def qualified(name):
    if not name:
        return None
    if name.startswith('.'):
        return PACKAGE + name
    return name if '.' in name else PACKAGE + '.' + name


def filter_summary(element):
    return {
        'actions': sorted({value(item, 'name') for item in element.findall('action') if value(item, 'name')}),
        'categories': sorted({value(item, 'name') for item in element.findall('category') if value(item, 'name')}),
        # Attribute presence, not URI values, exposes the capability without
        # ever dumping OAuth data, API keys, placeholders or metadata.
        'data_attributes': sorted({name.removeprefix(ANDROID)
                                  for item in element.findall('data')
                                  for name in item.attrib if name.startswith(ANDROID)}),
    }


def inspect(data):
    root = ET.fromstring(data)
    problems = []
    if root.tag != 'manifest' or root.get('package') != PACKAGE:
        problems.append('Unexpected manifest package.')
    app_nodes = root.findall('application')
    if len(app_nodes) != 1:
        raise ValueError('Expected exactly one application.')
    app = app_nodes[0]
    if qualified(value(app, 'name')) != CLOUD_APP:
        problems.append('Unexpected cloud application class.')
    for flag in ('allowBackup', 'usesCleartextTraffic'):
        if value(app, flag) != 'false':
            problems.append(f'Application {flag} must be false.')
    if value(app, 'debuggable') not in (None, 'false'):
        problems.append('Application is debuggable or debug flag unresolved.')
    permissions = sorted({value(e, 'name') for e in root
                          if (e.tag == 'uses-permission' or e.tag.startswith('uses-permission-sdk-'))
                          and value(e, 'name')})
    if 'android.permission.INTERNET' not in permissions:
        problems.append('Internet permission missing.')
    declarations = [{'name': value(e, 'name'), 'protection_level': value(e, 'protectionLevel')}
                    for e in root.findall('permission')]
    components, launchers, seen = [], [], set()
    for element in app:
        if element.tag not in COMPONENTS:
            continue
        name = qualified(value(element, 'name'))
        identifier = (element.tag, name)
        if not name or identifier in seen:
            problems.append('Missing or duplicate component declaration.')
        seen.add(identifier)
        exported = value(element, 'exported')
        filters = [filter_summary(item) for item in element.findall('intent-filter')]
        if exported not in (None, 'true', 'false') or (filters and exported is None):
            problems.append('Unresolved exported state or intent-filter without explicit export.')
        if any('android.intent.action.MAIN' in item['actions'] and
               'android.intent.category.LAUNCHER' in item['categories'] for item in filters):
            launchers.append((element.tag, name, exported))
        components.append({
            'kind': element.tag, 'name': name,
            'exported': exported if exported is not None else 'absent',
            'enabled': value(element, 'enabled'),
            'permission': value(element, 'permission') or value(app, 'permission'),
            'read_permission': value(element, 'readPermission'),
            'write_permission': value(element, 'writePermission'),
            'grant_uri_permissions': value(element, 'grantUriPermissions'),
            'filters': filters,
        })
    if launchers != [('activity', CLOUD_LAUNCHER, 'true')]:
        problems.append('Expected exactly one exported CloudMainActivity launcher.')
    exports = [item for item in components if item['exported'] == 'true']
    return {
        'manifest_sha256': hashlib.sha256(data).hexdigest(),
        'package': root.get('package'),
        'application': qualified(value(app, 'name')),
        'structural_gate': 'FAIL' if problems else 'PASS',
        'problems': problems,
        'permissions': permissions,
        'permissions_requiring_review': sorted(set(permissions) - BASE_PERMISSIONS),
        'permission_declarations': declarations,
        'components': components,
        'exported_components_requiring_review': [item for item in exports
                                                if item['name'] != CLOUD_LAUNCHER],
        'manual_review_required': True,
        'release_ready': False,
    }


def dependency_provenance(report, inventory):
    """Return Maven coordinates only from direct merger declarations, never paths.

    AGP's text report identifies manifest nodes by kind#name followed by
    indented ADDED/MERGED FROM entries. A missing match is left unresolved.
    """
    keys = {'uses-permission#' + p for p in inventory['permissions_requiring_review']}
    keys.update(item['kind'] + '#' + item['name']
                for item in inventory['exported_components_requiring_review'])
    result = {key: set() for key in keys}
    active = None
    coordinate = r'([A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+:[A-Za-z0-9_.+~-]+)'
    for line in report.splitlines():
        if line and not line[0].isspace() and not re.match(r'^(ADDED|MERGED|REJECTED|INJECTED|REMOVED)\s', line):
            active = line.strip() if line.strip() in keys else None
        if active:
            match = re.match(r'^(?:ADDED|MERGED) from \[' + coordinate + r'\]', line, re.I)
            if match:
                result[active].add(match.group(1))
    return {key: sorted(result[key]) for key in sorted(result)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', required=True, type=Path)
    parser.add_argument('--report', required=True, type=Path)
    parser.add_argument('--merger-report', type=Path, help='Optional AGP merger report; only dependency coordinates are retained.')
    args = parser.parse_args()
    if args.report.exists():
        parser.error('Use a fresh report path.')
    try:
        report = inspect(args.manifest.read_bytes())
        if args.merger_report:
            report['dependency_provenance'] = dependency_provenance(args.merger_report.read_text(encoding='utf-8'), report)
            report['candidate_problems'] = reviewed_candidate_problems(report)
            report['private_candidate_gate'] = 'FAIL' if report['candidate_problems'] else 'PASS'
    except (OSError, ET.ParseError, ValueError):
        report = {'structural_gate': 'FAIL', 'problems': ['Manifest missing or unreadable.'],
                  'manual_review_required': True, 'release_ready': False}
    with args.report.open('x', encoding='utf-8') as stream:
        json.dump(report, stream, indent=2)
        stream.write('\n')
    print('Cloud manifest structural gate:', report['structural_gate'],
          '— manual review still required')
    if args.merger_report:
        print('Reviewed private candidate gate:', report.get('private_candidate_gate', 'FAIL'), '— not a release approval')
    return 0 if report['structural_gate'] == 'PASS' and (not args.merger_report or report.get('private_candidate_gate') == 'PASS') else 1


if __name__ == '__main__':
    raise SystemExit(main())
