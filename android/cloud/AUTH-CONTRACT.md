# Native Auth / App Check — integration contract

`CloudApplication` initializes `NativeAuth` once, exclusively for the Gradle cloud build. The legacy Android and web builds are unchanged. If initialization fails, the local app remains usable; a future bridge must report `auth/not-configured` and must not expose cloud controls as ready.

## Commands and state

All `dispatch(Activity, operation, JSONObject, Callback)`, `snapshot()`, `addListener` / `removeListener` and `cancelInteractive(Activity)` calls run on the Android main thread. The bridge must enforce its existing trusted top-level asset origin, port/nonce, document generation, input limits and explicit UI intent (particularly Google account picker). Do not expose this service as an unrestricted JavaScript interface. Never log the input password/credentials or incoming request JSON.

| Operation | Arguments | Behavior |
|---|---|---|
| `status` | none | local account snapshot |
| `signInEmail` | `email`, `password`, `remember` boolean | signed-out only |
| `createEmail` | same | signed-out only; verification email attempted |
| `googleSignIn` | `remember` boolean | explicit Google credential picker on live Activity; signed-out only |
| `googleLink` | none | links to current Firebase UID, preserving remember choice |
| `resetPassword` | `email` | signed-out only, no success distinction for account-not-found |
| `verifyEmail` | none | signed-in only |
| `refreshAccount` | none | reload email verification/provider state |
| `signOut` | none | immediately invalidates session, completes after any in-flight mutation and provider session clear |
| `deleteAccount` | none | unavailable; must not bypass public-share erasure and verified account-deletion backend |

A successful command returns `{busy, available, generation, remember, account: null | {uid,email,emailVerified,providerData:[{providerId}]}, warning?}`. Errors are fixed `auth/...` codes, not raw SDK exceptions. No credential, ID token, refresh token or App Check token is returned. `busy=true` means session mutation is pending and no cloud operation is permitted; `account=null` in a busy snapshot must **not** be treated as a settled guest scope by the web UI. Only settled snapshots are applied after flushing prior local state and performing the existing account scope change. Suppress stale document responses by the port/controller generation. `cancelInteractive` cancels a visible Google picker on Activity destruction. An already-issued Firebase mutation cannot be cancelled by the SDK; sign-out holds the mutation gate until the SDK callback, then signs out again, preventing a late login from resurrecting an account. Account creation on the server is not undone by cancelling a subsequent sign-out flow. A failed verification email is reported as `warning: auth/verification-not-sent` after a successful creation, not as rollback.

`generation()`, `currentUid()` and `isBusy()` are readable from worker threads by the native Firestore adapter; verify generation and expected UID immediately before any cloud action/transaction and before forwarding its result. `app()` is the same default FirebaseApp used by auth and Firestore. `verifyAppCheck()` requires a successful nonexpired native SDK token (no token returned); it is a local readiness gate, not a substitute for Firebase server enforcement. Use it prior to cloud reads/writes. Do not initialize Firestore before Play Integrity installation.

The `remember` preference defaults to false. Firebase Auth otherwise persists on Android by default; process startup signs it out before consumers run if remember was not opted in. Process-only is the native equivalent of the web session preference; Activity recreation within the same process does not force another login. Sign-in starts with durable remember=false and commits the user choice only after success.

## Remaining proof and deployment configuration

- Compile against actual pinned Android/Firebase/AndroidX SDKs and run on physical Samsung S23; local Java source syntax was parsed in Java 8 mode. Eleven local simulated behavior tests using explicit fake SDK classes exercised attestation failure, pending login isolation, sign-out race and late results, remember and creation, token exclusion, rejected silent switch, picker cancellation and blocked deletion. These are mocks, not SDK/device validation.
- Register the real signing certificate SHA-256 in App Check Play Integrity on the existing project. Confirm distribution mode's attestation policy (sideloaded signed test APK versus Play Store) with Firebase console, token metrics, and server-side enforcement. Never include a debug provider in a release or substitute for failed attestation.
- Actual sign-in, email verification, password reset, linking/collision, offline resume, process death with both persistence choices, account switch isolation, credential picker cancellation, failure of App Check and interrupted tasks all require physical checks. No real account or database was accessed in implementation.
- No production configuration JSON or signing key is part of these sources.

SDK docs used: [Google sign-in with Firebase Android](https://firebase.google.com/docs/auth/android/google-signin), [Credential Manager Google button flow](https://developer.android.com/identity/sign-in/credential-manager-siwg-implementation), [Play Integrity App Check](https://firebase.google.com/docs/app-check/android/play-integrity-provider), [FirebaseApp.initializeApp](https://firebase.google.com/docs/reference/android/com/google/firebase/FirebaseApp), [AppCheck token API](https://firebase.google.com/docs/reference/android/com/google/firebase/appcheck/AppCheckToken).

## Étape suivante — raccordement du 28/12/2026

Le canal natif séparé, les contrôles d'identité côté application et la couche de synchronisation sont désormais préparés dans le projet Gradle isolé. Les sections antérieures décrivent l'état du premier lot. Les tests de contrat restent simulés ; la compilation du raccordement, la validation réelle sur appareil et l'audit du candidat signé sont obligatoires. La suppression de compte et le partage de playlists ne sont pas encore raccordés aux commandes natives. Aucune règle ou donnée de production n'a été modifiée.
