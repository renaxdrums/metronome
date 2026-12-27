"""Offline Firebase Android configuration gate for a future cloud-enabled build.

This checks the supplied JSON only. It never authenticates, talks to Firebase,
examines an APK signature or proves an App Check registration.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any, Sequence

PROJECT_ID = "renax-metronome"
PROJECT_NUMBER = "28917169589"
PACKAGE_NAME = "com.renaxdrums.metronome"
ANDROID_APP_ID = "1:28917169589:android:3e9ec9feca748530d32dfc"
CERT_SHA1 = "6AAC8956FF0C89EFF2DE890F0C30867BF6098714"
MAX_CONFIG_BYTES = 1024 * 1024

# The native Google Services plugin selects the first type-3 OAuth client when
# deriving default_web_client_id. Do not silently substitute another client.
OAUTH_ID = re.compile(re.escape(PROJECT_NUMBER) + r"-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com")
SHA1 = re.compile(r"(?:[a-fA-F0-9]{40}|(?:[a-fA-F0-9]{2}:){19}[a-fA-F0-9]{2})")


class ConfigError(ValueError):
    """Validation failure with a fixed, non-sensitive message."""


def _object(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _array(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _unique_pairs(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result = {}
    for key, value in pairs:
        if key in result:
            raise ConfigError("Clé JSON dupliquée.")
        result[key] = value
    return result


def _reject_constant(_value: str) -> None:
    raise ConfigError("Constante JSON non standard.")


def load_config(path: Path) -> Any:
    try:
        with path.open("rb") as stream:
            raw = stream.read(MAX_CONFIG_BYTES + 1)
        if len(raw) > MAX_CONFIG_BYTES:
            raise ConfigError("Fichier de configuration trop volumineux.")
        return json.loads(
            raw.decode("utf-8-sig"),
            object_pairs_hook=_unique_pairs,
            parse_constant=_reject_constant,
        )
    except ConfigError:
        raise
    except (OSError, ValueError, UnicodeError, RecursionError):
        # Do not expose paths, file contents or parser exception details.
        raise ConfigError("Fichier de configuration illisible ou JSON invalide.") from None


def _same_project_oauth_id(value: Any) -> bool:
    return isinstance(value, str) and OAUTH_ID.fullmatch(value) is not None


def _matching_certificate(value: Any) -> bool:
    return (
        isinstance(value, str)
        and SHA1.fullmatch(value) is not None
        and value.replace(":", "").upper() == CERT_SHA1
    )


def validate_config(data: Any) -> None:
    if not isinstance(data, dict):
        raise ConfigError("La configuration doit être un objet JSON.")

    project = _object(data.get("project_info"))
    if project.get("project_id") != PROJECT_ID:
        raise ConfigError("Projet Firebase inattendu.")
    if project.get("project_number") != PROJECT_NUMBER:
        raise ConfigError("Numéro du projet Firebase incohérent.")

    matches = [
        client
        for client in _array(data.get("client"))
        if isinstance(client, dict)
        and _object(_object(client.get("client_info")).get("android_client_info")).get(
            "package_name"
        )
        == PACKAGE_NAME
    ]
    if len(matches) != 1:
        raise ConfigError("Il faut un unique client Firebase pour le package Android RENAX.")
    client = matches[0]
    if _object(client.get("client_info")).get("mobilesdk_app_id") != ANDROID_APP_ID:
        raise ConfigError("Identifiant de l’application Android Firebase inattendu.")

    keys = _array(client.get("api_key"))
    key = _object(keys[0]).get("current_key") if keys else None
    if not isinstance(key, str) or not key or any(c.isspace() for c in key):
        raise ConfigError("Configuration de clé d’API Android absente ou invalide.")

    oauth = [
        entry for entry in _array(client.get("oauth_client")) if isinstance(entry, dict)
    ]
    web_client = next(
        (
            entry
            for entry in oauth
            if type(entry.get("client_type")) is int and entry["client_type"] == 3
        ),
        None,
    )
    if not web_client or not _same_project_oauth_id(web_client.get("client_id")):
        raise ConfigError("Client OAuth Web (type 3) absent ou incohérent avec le projet.")

    for entry in oauth:
        if type(entry.get("client_type")) is not int or entry["client_type"] != 1:
            continue
        android = _object(entry.get("android_info"))
        if (
            _same_project_oauth_id(entry.get("client_id"))
            and android.get("package_name") == PACKAGE_NAME
            and _matching_certificate(android.get("certificate_hash"))
        ):
            return
    raise ConfigError(
        "Client OAuth Android (type 1) absent pour le package et le certificat SHA-1 RENAX. "
        "Enregistrer l’empreinte officielle dans Firebase puis télécharger le nouveau JSON."
    )


def main(args: Sequence[str] | None = None) -> int:
    args = list(sys.argv[1:] if args is None else args)
    if args in (["-h"], ["--help"]):
        print("Usage : python android/firebase_preflight.py <google-services.json>")
        return 0
    if len(args) != 1 or args[0].startswith("-"):
        print("Usage : python android/firebase_preflight.py <google-services.json>", file=sys.stderr)
        return 2
    try:
        validate_config(load_config(Path(args[0])))
    except ConfigError as exc:
        # ConfigError contains only messages declared in this module.
        print("Configuration rejetée : " + str(exc), file=sys.stderr)
        return 1
    print("Configuration Android RENAX : contrôles JSON et OAuth réussis.")
    print("Signature effective de l’APK, App Check et connexion réelle : non vérifiés.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
