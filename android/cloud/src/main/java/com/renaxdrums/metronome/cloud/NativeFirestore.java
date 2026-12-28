package com.renaxdrums.metronome.cloud;

import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import com.google.firebase.Timestamp;
import com.google.firebase.firestore.CollectionReference;
import com.google.firebase.firestore.DocumentReference;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.firebase.firestore.FieldPath;
import com.google.firebase.firestore.FieldValue;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.FirebaseFirestoreSettings;
import com.google.firebase.firestore.MemoryCacheSettings;
import com.google.firebase.firestore.Query;
import com.google.firebase.firestore.Source;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/**
 * Native counterpart to cloud-backup.js and playlist-sharing.js. No arbitrary
 * path or Firestore SDK object crosses the bridge. Construct exactly once,
 * before Firestore is first used, after NativeAuth installs App Check.
 *
 * Server-only reads; no persistent SDK cache or asynchronous offline writes.
 * The existing scope-specific business outbox remains responsible for durable
 * local edits, conflict resolution, and retries.
 */
public final class NativeFirestore {
    private final NativeAuth auth;
    private final FirebaseFirestore db;
    private final AtomicBoolean active = new AtomicBoolean(false);
    // One instance per app process. Large payload validation/decoding must not
    // block the Activity or the audio WebView.
    private final Executor worker = Executors.newSingleThreadExecutor();

    public NativeFirestore(NativeAuth auth) {
        this.auth = auth;
        this.db = FirebaseFirestore.getInstance(auth.app());
        // Fail closed rather than silently accepting the SDK's default disk cache.
        db.setFirestoreSettings(new FirebaseFirestoreSettings.Builder()
                .setLocalCacheSettings(MemoryCacheSettings.newBuilder().build()).build());
    }

    private interface Operation<T> { Task<T> start(Session session) throws Exception; }
    private final class Session {
        final String uid;
        final long generation;
        Session(String uid) {
            this.uid = uid;
            this.generation = auth.generation();
            check();
        }
        void check() {
            FirestoreContract.sameSession(uid, generation, auth.currentUid(), auth.generation(), auth.isBusy());
        }
    }

    /** The caller must additionally compare its own document/port and storage scope. */
    private <T> Task<T> execute(String expectedUid, boolean requiresAccount, Operation<T> operation) {
        if (requiresAccount || expectedUid != null) {
            try { FirestoreContract.uid(expectedUid); }
            catch (Exception e) { return Tasks.forException(e); }
        }
        final Session session;
        try { session = new Session(expectedUid); }
        catch (Exception e) { return Tasks.forException(e); }
        // One in-flight operation; avoid bridge-driven unbounded SDK work/cost.
        if (!active.compareAndSet(false, true))
            return Tasks.forException(new IllegalStateException("Opération cloud déjà en cours."));
        try {
            Task<T> guarded = auth.verifyAppCheck().continueWithTask(worker, checked -> {
                session.check();
                if (!checked.isSuccessful()) return Tasks.forException(failure(checked));
                return operation.start(session);
            }).continueWith(worker, result -> {
                session.check();
                if (!result.isSuccessful()) throw failure(result);
                return result.getResult();
            });
            // Also released on task cancellation (continueWith can be skipped).
            guarded.addOnCompleteListener(Runnable::run, ignored -> active.set(false));
            return guarded;
        } catch (Exception e) {
            active.set(false);
            return Tasks.forException(e);
        }
    }

    private static Exception failure(Task<?> task) {
        Exception error = task.getException();
        return error == null ? new IllegalStateException("Opération cloud annulée.") : error;
    }

    private CollectionReference records(String uid) {
        return db.collection("users").document(uid).collection("records");
    }

    private DocumentReference permit(String uid, String kind) {
        return db.collection("users").document(uid).collection("limits").document(kind);
    }

    private DocumentReference share(String id) { return db.collection("playlistShares").document(id); }
    private static Map<String,Object> fields(Object... values) {
        Map<String,Object> map = new LinkedHashMap<>();
        for (int i = 0; i < values.length; i += 2) map.put((String) values[i], values[i + 1]);
        return map;
    }

    private static Object field(DocumentSnapshot doc, String key) {
        Object val = doc.get(key);
        if (val == null) throw new IllegalArgumentException("Données distantes incomplètes.");
        return val;
    }
    private static String string(DocumentSnapshot doc, String key) {
        Object val = field(doc, key);
        if (!(val instanceof String)) throw new IllegalArgumentException("Données distantes invalides.");
        return (String) val;
    }
    private static long integer(DocumentSnapshot doc, String key) {
        Object val = field(doc, key);
        if (!(val instanceof Long)) throw new IllegalArgumentException("Données distantes invalides.");
        return (Long) val;
    }
    private static boolean bool(DocumentSnapshot doc, String key) {
        Object val = field(doc, key);
        if (!(val instanceof Boolean)) throw new IllegalArgumentException("Données distantes invalides.");
        return (Boolean) val;
    }
    private static Timestamp timestamp(DocumentSnapshot doc, String key) {
        Object val = field(doc, key);
        if (!(val instanceof Timestamp)) throw new IllegalArgumentException("Données distantes invalides.");
        return (Timestamp) val;
    }
    private static long millis(Timestamp t) {
        return t.getSeconds() * 1000L + t.getNanoseconds() / 1_000_000L;
    }
    private static JSONObject objectPayload(String payload) {
        FirestoreContract.payload(payload);
        try { return new JSONObject(payload); }
        catch (JSONException e) { throw new IllegalArgumentException("Sauvegarde cloud invalide."); }
    }
    private static void validateRecordId(String id) {
        FirestoreContract.recordId(id);
        if ("catalog".equals(id)) return;
        try {
            int prefix = id.indexOf('_');
            String decoded = URLDecoder.decode(id.substring(prefix + 1), "UTF-8");
            FirestoreContract.payload("{\"ids\":" + decoded + "}");
            JSONArray ids = new JSONArray(decoded);
            int count = "profile".equals(id.substring(0,prefix)) ? 1 : 2;
            if (ids.length() != count) throw new IllegalArgumentException("Identifiant de sauvegarde invalide.");
            StringBuilder canonical = new StringBuilder("[");
            for (int i = 0; i < count; i++) {
                Object value = ids.get(i);
                FirestoreContract.require(value instanceof String && ((String)value).length() <= 128,
                        "Identifiant de sauvegarde invalide.");
                if (i != 0) canonical.append(',');
                appendJsQuoted(canonical, (String)value);
            }
            canonical.append(']');
            FirestoreContract.require(id.substring(prefix + 1).equals(uriEncode(canonical.toString())),
                    "Identifiant de sauvegarde non canonique.");
        } catch (Exception e) { throw new IllegalArgumentException("Identifiant de sauvegarde invalide."); }
    }
    private static void appendJsQuoted(StringBuilder out, String value) {
        out.append('"');
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '"': out.append("\\\""); break;
                case '\\': out.append("\\\\"); break;
                case '\b': out.append("\\b"); break;
                case '\f': out.append("\\f"); break;
                case '\n': out.append("\\n"); break;
                case '\r': out.append("\\r"); break;
                case '\t': out.append("\\t"); break;
                default:
                    boolean badSurrogate = Character.isHighSurrogate(c)
                            ? (i + 1 == value.length() || !Character.isLowSurrogate(value.charAt(i + 1)))
                            : Character.isLowSurrogate(c) && (i == 0 || !Character.isHighSurrogate(value.charAt(i - 1)));
                    if (c < 0x20 || badSurrogate) {
                        out.append("\\u");
                        String hex = Integer.toHexString(c);
                        for (int n = hex.length(); n < 4; n++) out.append('0');
                        out.append(hex);
                    } else out.append(c);
            }
        }
        out.append('"');
    }
    private static String uriEncode(String value) {
        StringBuilder out = new StringBuilder();
        final String hex = "0123456789ABCDEF";
        for (byte b : value.getBytes(StandardCharsets.UTF_8)) {
            int c = b & 0xff;
            if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')
                    || "._~!'()*-".indexOf(c) >= 0) out.append((char)c);
            else out.append('%').append(hex.charAt(c >>> 4)).append(hex.charAt(c & 0xf));
        }
        return out.toString();
    }

    private static void validateRecordPayload(String id, String payload) {
        JSONObject data = objectPayload(payload);
        try {
            if ("catalog".equals(id)) {
                FirestoreContract.require("catalog".equals(data.get("type")) && data.get("profileIds") instanceof JSONArray,
                        "Catalogue cloud invalide.");
                return;
            }
            int prefix = id.indexOf('_');
            String type = id.substring(0,prefix);
            JSONArray ids = new JSONArray(URLDecoder.decode(id.substring(prefix + 1), "UTF-8"));
            FirestoreContract.require(type.equals(data.get("type")), "Sauvegarde cloud invalide.");
            if ("profile".equals(type)) {
                FirestoreContract.require(ids.get(0).equals(data.get("id")) && data.get("songIds") instanceof JSONArray
                        && data.get("name") instanceof String, "Profil cloud invalide.");
            } else {
                FirestoreContract.require(ids.get(0).equals(data.get("profileId"))
                        && ids.get(1).equals(data.getJSONObject("song").get("id")), "Track cloud invalide.");
            }
        } catch (Exception e) { throw new IllegalArgumentException("Sauvegarde cloud invalide."); }
    }
    private static Map<String,Object> record(long rev, String payload, boolean deleted, String op, String device, Long updated) {
        return fields("revision", rev, "payload", deleted ? null : payload, "deleted", deleted,
                "operationId", op, "device", device, "updatedAt", updated,
                "modifiedAt", FirestoreContract.modifiedAt(op, updated));
    }
    private static Map<String,Object> decodeRecord(DocumentSnapshot doc) {
        validateRecordId(doc.getId());
        FirestoreContract.require(integer(doc, "schema") == 1, "Version cloud incompatible.");
        long revision = integer(doc, "revision");
        FirestoreContract.revision(revision, false);
        boolean deleted = bool(doc, "deleted");
        String payload = string(doc, "payload"), op = string(doc, "operationId"), device = string(doc, "device");
        FirestoreContract.operation(op);
        FirestoreContract.device(device);
        if (deleted) FirestoreContract.require(payload.isEmpty(), "Suppression cloud invalide.");
        else validateRecordPayload(doc.getId(), payload);
        return record(revision, payload, deleted, op, device, millis(timestamp(doc, "updatedAt")));
    }

    /**
     * API page is {records: {recordId: RemoteRecord}, nextCursor: string|null}.
     * The caller must collect all pages before first materialization. A full
     * page may require one additional empty read; tombstones are retained.
     */
    public Task<Map<String,Object>> listRecords(String expectedUid, String afterId, int pageSize) {
        return execute(expectedUid, true, session -> {
            FirestoreContract.pageSize(pageSize);
            Query query = records(session.uid).orderBy(FieldPath.documentId()).limit(pageSize);
            if (afterId != null) {
                validateRecordId(afterId);
                query = query.startAfter(afterId);
            }
            return query.get(Source.SERVER).continueWith(worker, result -> {
                session.check();
                if (!result.isSuccessful()) throw failure(result);
                Map<String,Object> decoded = new LinkedHashMap<>();
                List<DocumentSnapshot> docs = result.getResult().getDocuments();
                for (DocumentSnapshot doc : docs) decoded.put(doc.getId(), decodeRecord(doc));
                return fields("records", decoded, "nextCursor",
                        docs.size() == pageSize ? docs.get(docs.size() - 1).getId() : null);
            });
        });
    }

    /**
     * Idempotent optimistic transaction, result {record: RemoteRecord} or
     * {conflict: RemoteRecord}. No acknowledgement until the server commits.
     * Permit + current record + immutable history match firestore.rules.
     */
    public Task<Map<String,Object>> writeRecord(String expectedUid, String id, long expectedRevision,
                                                String payload, boolean deleted, String operationId, String device) {
        return execute(expectedUid, true, session -> {
            validateRecordId(id);
            FirestoreContract.revision(expectedRevision, true);
            FirestoreContract.operation(operationId);
            FirestoreContract.device(device);
            if (deleted) FirestoreContract.require(payload == null || payload.isEmpty(), "Suppression cloud invalide.");
            else validateRecordPayload(id, payload);
            final String content = deleted ? "" : payload;
            DocumentReference ref = records(session.uid).document(id);
            return db.runTransaction(tx -> {
                session.check();
                DocumentSnapshot existing = tx.get(ref);
                Map<String,Object> current = existing.exists() ? decodeRecord(existing) : null;
                long revision = current == null ? 0L : (Long) current.get("revision");
                if (current != null && operationId.equals(current.get("operationId"))) {
                    FirestoreContract.require(deleted == (Boolean)current.get("deleted")
                            && java.util.Objects.equals(deleted ? null : content, current.get("payload")),
                            "Identifiant d’opération déjà utilisé.");
                    return fields("record", current);
                }
                if (revision != expectedRevision)
                    return fields("conflict", current != null ? current : record(0, null, true, "", "", null));
                DocumentReference budgetRef = permit(session.uid, "writes");
                DocumentSnapshot budget = tx.get(budgetRef);
                // No legacy permission-denied bypass: the current rules must be deployed.
                Map<String,Object> allowance = budget(budget, false, false);
                allowance.put("recordId", id);
                allowance.put("operationId", operationId);
                long next = FirestoreContract.nextRevision(revision);
                Map<String,Object> data = fields("schema", 1, "revision", next, "payload", content,
                        "deleted", deleted, "operationId", operationId, "device", device,
                        "updatedAt", FieldValue.serverTimestamp());
                session.check();
                tx.set(budgetRef, allowance);
                tx.set(ref, data);
                tx.set(ref.collection("history").document(Long.toString(next)), data);
                return fields("record", record(next, content, deleted, operationId, device, null));
            });
        });
    }

    private static Map<String,Object> budget(DocumentSnapshot doc, boolean shares, boolean creating) {
        long window = doc.exists() ? millis(timestamp(doc, "windowStart")) : 0L;
        boolean reset = FirestoreContract.resetBudget(doc.exists(), window, System.currentTimeMillis());
        long oldCount = doc.exists() ? integer(doc, "count") : 0;
        int count = FirestoreContract.nextCount(reset, oldCount,
                shares ? FirestoreContract.SHARE_WRITES : FirestoreContract.RECORD_WRITES);
        Map<String,Object> result = fields("windowStart", reset ? FieldValue.serverTimestamp() : timestamp(doc, "windowStart"),
                "count", count, "updatedAt", FieldValue.serverTimestamp());
        if (shares) result.put("total", FirestoreContract.nextShareTotal(doc.exists() ? integer(doc, "total") : 0, creating));
        return result;
    }

    /** Public capability link, guest or signed-in. No list or owner UID returned. */
    public Task<Map<String,Object>> readShare(String expectedUidOrNull, String shareId) {
        return execute(expectedUidOrNull, false, session -> {
            FirestoreContract.shareId(shareId);
            return share(shareId).get(Source.SERVER).continueWith(worker, result -> {
                session.check();
                if (!result.isSuccessful()) throw failure(result);
                DocumentSnapshot doc = result.getResult();
                if (!doc.exists() || bool(doc, "revoked")) throw new IllegalStateException("Lien indisponible.");
                long rev = shareRevision(doc);
                String payload = string(doc, "payload");
                validateSharePayload(string(doc, "profileId"), payload);
                return fields("schema", 1, "revision", rev, "payload", payload, "revoked", false);
            });
        });
    }

    private static long shareRevision(DocumentSnapshot doc) {
        FirestoreContract.require(integer(doc, "schema") == 1, "Version de partage incompatible.");
        long revision = integer(doc, "revision");
        FirestoreContract.revision(revision, false);
        return revision;
    }

    private static void validateSharePayload(String profileId, String payload) {
        FirestoreContract.profileId(profileId);
        JSONObject profile = objectPayload(payload);
        try {
            FirestoreContract.require(profileId.equals(profile.get("id")) && profile.get("name") instanceof String
                    && profile.get("songs") instanceof JSONArray, "Playlist cloud invalide.");
        } catch (JSONException e) { throw new IllegalArgumentException("Playlist cloud invalide."); }
    }

    /** Owner only. Metadata only; bounded query by existing rule (max 200). */
    public Task<Map<String,Object>> listOwnedShares(String expectedUid, String afterId, int pageSize) {
        return execute(expectedUid, true, session -> {
            FirestoreContract.pageSize(pageSize);
            Query query = db.collection("playlistShares").whereEqualTo("ownerUid", session.uid)
                    .orderBy(FieldPath.documentId()).limit(pageSize);
            if (afterId != null) {
                FirestoreContract.shareId(afterId);
                query = query.startAfter(afterId);
            }
            return query.get(Source.SERVER).continueWith(worker, result -> {
                session.check();
                if (!result.isSuccessful()) throw failure(result);
                List<Map<String,Object>> output = new ArrayList<>();
                List<DocumentSnapshot> docs = result.getResult().getDocuments();
                for (DocumentSnapshot doc : docs) {
                    FirestoreContract.shareId(doc.getId());
                    FirestoreContract.require(session.uid.equals(string(doc, "ownerUid")), "Compte cloud inattendu.");
                    output.add(fields("shareId", doc.getId(), "profileId", string(doc, "profileId"),
                            "revision", shareRevision(doc), "revoked", bool(doc, "revoked")));
                }
                return fields("shares", output, "nextCursor",
                        docs.size() == pageSize ? docs.get(docs.size() - 1).getId() : null);
            });
        });
    }

    /**
     * Share creation: caller supplies retained crypto-random 32-hex token, as
     * in playlist-sharing.js. Revoked or already-existing tokens cannot be
     * overwritten: the rules require revision + 1 for updates, whereas create
     * writes revision 1. If acknowledgement is lost, discover owned links.
     */
    public Task<Map<String,Object>> createShare(String expectedUid, String token, String profileId, String payload) {
        return execute(expectedUid, true, session -> {
            FirestoreContract.shareId(token);
            FirestoreContract.require(profileId != null && !profileId.startsWith("shared_"),
                    "Une playlist reçue ne peut pas être republiée.");
            validateSharePayload(profileId, payload);
            DocumentReference ref = share(token);
            return db.runTransaction(tx -> {
                session.check();
                // Do not get a newly generated token: the rules permit get
                // only on existing non-revoked shares, not nonexistent docs.
                DocumentReference budgetRef = permit(session.uid, "shares");
                Map<String,Object> allowance = budget(tx.get(budgetRef), true, true);
                allowance.put("shareId", token);
                session.check();
                tx.set(budgetRef, allowance);
                tx.set(ref, fields("schema", 1, "ownerUid", session.uid, "profileId", profileId, "revision", 1,
                        "payload", payload, "revoked", false, "createdAt", FieldValue.serverTimestamp(),
                        "updatedAt", FieldValue.serverTimestamp()));
                return fields("shareId", token, "revision", 1L);
            });
        });
    }

    /** Update or explicit revoke; revocation erases payload, never hard deletes. */
    public Task<Map<String,Object>> changeShare(String expectedUid, String token, String profileId,
                                               String payload, boolean revoke) {
        return execute(expectedUid, true, session -> {
            FirestoreContract.shareId(token);
            FirestoreContract.profileId(profileId);
            if (!revoke) validateSharePayload(profileId, payload);
            else FirestoreContract.require(payload == null || payload.isEmpty(), "Révocation cloud invalide.");
            DocumentReference ref = share(token);
            return db.runTransaction(tx -> {
                session.check();
                DocumentSnapshot current = tx.get(ref);
                FirestoreContract.require(current.exists() && session.uid.equals(string(current, "ownerUid"))
                        && profileId.equals(string(current, "profileId")) && !bool(current, "revoked"), "Lien indisponible.");
                long revision = shareRevision(current);
                if (!revoke && payload.equals(string(current, "payload")))
                    return fields("shareId", token, "revision", revision);
                DocumentReference budgetRef = permit(session.uid, "shares");
                Map<String,Object> allowance = budget(tx.get(budgetRef), true, false);
                allowance.put("shareId", token);
                long next = FirestoreContract.nextRevision(revision);
                session.check();
                tx.set(budgetRef, allowance);
                tx.update(ref, fields("revision", next, "payload", revoke ? "" : payload, "revoked", revoke,
                        "updatedAt", FieldValue.serverTimestamp()));
                return fields("shareId", token, "revision", next, "revoked", revoke);
            });
        });
    }
}
