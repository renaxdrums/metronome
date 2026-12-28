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
    except (OSError, ET.ParseError, ValueError):
        report = {'structural_gate': 'FAIL', 'problems': ['Manifest missing or unreadable.'],
                  'manual_review_required': True, 'release_ready': False}
    with args.report.open('x', encoding='utf-8') as stream:
        json.dump(report, stream, indent=2)
        stream.write('\n')
    print('Cloud manifest structural gate:', report['structural_gate'],
          '— manual review still required')
    return 0 if report['structural_gate'] == 'PASS' else 1


if __name__ == '__main__':
    raise SystemExit(main())
