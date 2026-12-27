# Native Firestore adapter — isolated integration stage

The adapter targets the exact web contract at PR #163 SHA b989537d:
`cloud-backup.js`, `playlist-sharing.js`, `firestore.rules` (matching
Git blobs b2a93a22fdf2c2ab74cc59f99a9bab9d6a75a50a,
faf5da851142af6bd9ef81255dfd47b74560fa1d,
478e12087e0bb90ab604d4e2adbe90be44be714f respectively).

## Contract and safety

- Initialize one `NativeFirestore(NativeAuth)` per app process after App Check
  provider installation, before any other Firestore access. The caller must pass
  the current **storage scope's** UID, not an arbitrary remote account. The
  adapter independently verifies the current SDK UID and auth generation before
  starting work, at each transaction callback, and before returning a result.
- Firestore uses only a memory cache. No offline Firestore write queue, no disk
  cache, generic document paths, token exposure, or raw delete. Reads are
  `Source.SERVER`; writes are acknowledged only by the transaction result.
  The existing per-scope durable business outbox—not SDK persistence—is the
  source of local/offline edits.
- `listRecords(uid, afterId, pageSize)` returns
  `{records: {recordId: RemoteRecord}, nextCursor: string|null}`. Page size
  1–8. Consume all pages before first merge/materialization; never upload the
  default catalog before verified server state. Pagination is not a single
  cross-page snapshot; a concurrent edit may require a subsequent full scan,
  and revision checks must reject stale writes. Use the existing sync-core
  merge algorithm, operation IDs and pending expected revisions.
- `writeRecord(uid,id,expectedRevision,payload,deleted,operationId,device)`
  produces `{record}` or `{conflict}`, with the existing RemoteRecord fields.
  Record + immutable history + write permit use one atomic transaction. A
  repeated operation ID is accepted only if content/deletion matches. Never
  discard local pending edits on network failure, quota error, denied permit,
  changed scope, or failed App Check. The rules remain authoritative.
- `readShare(uidOrNull, token)`: exact 32-hex token, no list for guests, no owner
  UID returned. `listOwnedShares(uid, afterId, pageSize)` returns paginated
  `{shares,nextCursor}` containing owner-only metadata. `createShare` uses the
  cryptographically random token prepared by the existing application; no read
  on a missing share (rules deny it), no automatic duplicate token on retry.
  If acknowledgement is lost, rediscover the owner's existing share. A revoked
  link cannot be reused. `changeShare` updates or explicitly revokes and clears
  content atomically with the existing share permit.
- The adapter intentionally does not bypass permission-denied permits even if
  an older deployed ruleset does not expose them. Verify live rule compatibility
  separately; do not modify deployed rules in this work.
- One active cloud operation, bounded JSON syntax/depth/bytes, path and revision
  validation, background payload processing. Server rules enforce per-account
  budgets; local client clock skew may cause safe transaction denial. Full
  musical library validation remains the existing `validateLibrary`.
- Account switches cannot revoke an already transmitted/committed request. The
  rules bind each write to the authenticated owner, and old results are rejected
  by generation. A same-account retry must retain its operation ID and expected
  revision. The host must also check port/document lifetime and scope immediately
  before returning/applying *any* result, flush local pending edits and switch
  scope before importing data. The adapter does not implement these host steps.

## Not yet integrated or validated

No bridge, account UI, state subscription, live synchronization loop, automatic
guest import, account-erasure orchestration, real Firebase access, production
rule change, signing or Android runtime validation is included in this stage.
No cloud controls should become visible based on this code alone.

The existing export channel's 128 KiB message cap cannot carry cloud pages.
A separate origin/nonce-bound, bounded/chunked request/response transport is
needed before connecting the adapter (8 records may approach 8 MB raw, more
when JSON-escaped); validate limits, request IDs, lifecycle, generation and
scope on every chunk. Do not weaken the existing export bridge.

## Local validation

The JDK-only `tests/FirestoreContractTest.java` checks the pure path, JSON,
revision, epoch, permit and payload limits (45 assertions). It does not mock
Firestore success. Java parsing and SDK compilation are separate checks. Test
real emulator/service rule compatibility, conflicts, dropped responses, account
switch while a request is in flight, restart, offline editing and reconnection,
quota limits/revoked shares and App Check rejection on the signed S23 candidate.

## Étape suivante — raccordement du 28/12/2026

Le canal natif séparé, les contrôles d'identité côté application et la couche de synchronisation sont désormais préparés dans le projet Gradle isolé. Les sections antérieures décrivent l'état du premier lot. Les tests de contrat restent simulés ; la compilation du raccordement, la validation réelle sur appareil et l'audit du candidat signé sont obligatoires. La suppression de compte et le partage de playlists ne sont pas encore raccordés aux commandes natives. Aucune règle ou donnée de production n'a été modifiée.
