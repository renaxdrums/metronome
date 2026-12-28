package com.renaxdrums.metronome.cloud;

import java.nio.charset.StandardCharsets;
import java.util.Objects;
import java.util.regex.Pattern;

/** Pure validation for the existing RENAX cloud schema. No Android or SDK dependency. */
final class FirestoreContract {
    static final int MAX_PAYLOAD_CHARS = 800_000;
    // Firestore caps complete documents at 1 MiB. Leave space for metadata.
    static final int MAX_PAYLOAD_BYTES = 1_000_000;
    static final int MAX_RECORD_ID_BYTES = 1500;
    static final int MAX_PAGE_SIZE = 8;
    static final long MAX_JS_INTEGER = 9_007_199_254_740_991L;
    static final long WINDOW_MILLIS = 60_000L;
    static final int RECORD_WRITES = 120, SHARE_WRITES = 60, TOTAL_SHARES = 100;
    private static final Pattern OPERATION = Pattern.compile("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");
    private static final Pattern SHARE = Pattern.compile("[0-9a-f]{32}");

    private FirestoreContract() {}
    /** Distinguish an exhausted budget from an unavailable account/transport. */
    static final class QuotaExceeded extends IllegalStateException {
        QuotaExceeded(String message) { super(message); }
    }

    static boolean quotaExceeded(Throwable error) {
        for (int depth=0;error!=null&&depth<32;depth++,error=error.getCause()) {
            if (error instanceof QuotaExceeded) return true;
            if (error.getCause()==error) break;
        }
        return false;
    }


    static void sameSession(String uid, long generation, String actualUid, long actualGeneration, boolean busy) {
        if (busy || generation != actualGeneration || !Objects.equals(uid, actualUid))
            throw new IllegalStateException("Session cloud modifiée.");
    }

    static void uid(String uid) {
        require(uid != null && !uid.isEmpty() && uid.length() <= 128 && !uid.contains("/")
                && !uid.equals(".") && !uid.equals("..") && !(uid.startsWith("__") && uid.endsWith("__")),
                "Compte cloud invalide.");
    }

    static void recordId(String id) {
        require(id != null && id.length() <= MAX_RECORD_ID_BYTES, "Identifiant de sauvegarde invalide.");
        if ("catalog".equals(id)) return;
        int prefix = id.startsWith("profile_") ? 8 : id.startsWith("song_") ? 5 : 0;
        require(prefix > 0, "Identifiant de sauvegarde invalide.");
        String ids = id.substring(prefix);
        require(ids.startsWith("%5B") && ids.endsWith("%5D"), "Identifiant de sauvegarde invalide.");
        for (int i = 0; i < ids.length(); i++) {
            char c = ids.charAt(i);
            if (c == '%') {
                require(i + 2 < ids.length() && upperHex(ids.charAt(i + 1)) && upperHex(ids.charAt(i + 2)),
                        "Identifiant de sauvegarde invalide.");
                i += 2;
            } else require((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')
                            || "._~!'()*-".indexOf(c) >= 0, "Identifiant de sauvegarde invalide.");
        }
    }

    private static boolean upperHex(char c) {
        return (c >= '0' && c <= '9') || (c >= 'A' && c <= 'F');
    }

    static void shareId(String id) {
        require(id != null && SHARE.matcher(id).matches(), "Lien de partage invalide.");
    }

    static void operation(String operationId) {
        require(operationId != null && OPERATION.matcher(operationId).matches(), "Opération cloud invalide.");
    }

    static long modifiedAt(String operationId, Long serverTime) {
        if (operationId != null && OPERATION.matcher(operationId).matches() && operationId.charAt(14) == '7')
            return Long.parseLong(operationId.substring(0, 8) + operationId.substring(9, 13), 16);
        return serverTime == null ? 0 : serverTime;
    }

    static void revision(long revision, boolean zeroAllowed) {
        require(revision >= (zeroAllowed ? 0 : 1) && revision <= MAX_JS_INTEGER, "Révision cloud invalide.");
    }

    static long nextRevision(long revision) {
        revision(revision, true);
        require(revision < MAX_JS_INTEGER, "Révision cloud épuisée.");
        return revision + 1;
    }

    static void device(String value) {
        require(value != null && !value.isEmpty() && value.length() <= 128, "Appareil cloud invalide.");
    }

    static void profileId(String value) {
        require(value != null && !value.isEmpty() && value.length() <= 128, "Playlist cloud invalide.");
    }

    /** Bounds JSON before handing it to the recursive Android JSON parser. */
    static void payload(String value) {
        require(value != null && !value.isEmpty() && value.length() <= MAX_PAYLOAD_CHARS,
                "Sauvegarde cloud trop volumineuse ou vide.");
        require(value.getBytes(StandardCharsets.UTF_8).length <= MAX_PAYLOAD_BYTES,
                "Sauvegarde cloud trop volumineuse.");
        new StrictJson(value).parseObject();
    }

    /** Android's org.json is intentionally permissive; reject non-JSON first. */
    private static final class StrictJson {
        private final String s;
        private int i, nodes;
        StrictJson(String s) { this.s = s; }
        void parseObject() {
            ws();
            check(i < s.length() && s.charAt(i) == '{');
            value(0);
            ws();
            check(i == s.length());
        }
        void value(int depth) {
            check(depth <= 32 && ++nodes <= 200_000);
            ws();
            check(i < s.length());
            char c = s.charAt(i);
            if (c == '{' || c == '[') {
                i++;
                char end = c == '{' ? '}' : ']';
                ws();
                if (take(end)) return;
                do {
                    if (c == '{') {
                        ws();
                        string();
                        ws();
                        check(take(':'));
                    }
                    value(depth + 1);
                    ws();
                    if (take(end)) return;
                } while (take(','));
                check(false);
            } else if (c == '"') string();
            else if (c == 't') literal("true");
            else if (c == 'f') literal("false");
            else if (c == 'n') literal("null");
            else number();
        }
        void string() {
            check(take('"'));
            while (i < s.length()) {
                char c = s.charAt(i++);
                if (c == '"') return;
                check(c >= 0x20);
                if (c == '\\') {
                    check(i < s.length());
                    char escape = s.charAt(i++);
                    if (escape == 'u') {
                        for (int n = 0; n < 4; n++) {
                            check(i < s.length());
                            char hex = s.charAt(i++);
                            check((hex >= '0' && hex <= '9') || (hex >= 'A' && hex <= 'F')
                                    || (hex >= 'a' && hex <= 'f'));
                        }
                    } else check(escape == '"' || escape == '\\' || escape == '/' || escape == 'b'
                            || escape == 'f' || escape == 'n' || escape == 'r' || escape == 't');
                }
            }
            check(false);
        }
        void number() {
            take('-');
            if (!take('0')) { check(digit()); digits(); }
            if (take('.')) { check(digit()); digits(); }
            if (take('e') || take('E')) {
                if (!take('+')) take('-');
                check(digit());
                digits();
            }
        }
        boolean digit() {
            if (i >= s.length() || s.charAt(i) < '0' || s.charAt(i) > '9') return false;
            i++; return true;
        }
        void digits() { while (digit()) {} }
        void literal(String value) { check(s.startsWith(value, i)); i += value.length(); }
        boolean take(char c) {
            if (i < s.length() && s.charAt(i) == c) { i++; return true; }
            return false;
        }
        void ws() { while (i < s.length() && " \t\n\r".indexOf(s.charAt(i)) >= 0) i++; }
        void check(boolean valid) { require(valid, "Sauvegarde cloud invalide ou trop complexe."); }
    }

    static int pageSize(int size) {
        require(size > 0 && size <= MAX_PAGE_SIZE, "Taille de page cloud invalide.");
        return size;
    }

    static boolean resetBudget(boolean exists, long window, long now) {
        return !exists || now >= window && now - window >= WINDOW_MILLIS;
    }

    static int nextCount(boolean reset, long count, int max) {
        if (reset) return 1;
        require(count > 0 && count <= max, "Quota cloud invalide.");
        if (count == max) throw new QuotaExceeded("Quota cloud atteint ; réessayer plus tard.");
        return (int) count + 1;
    }

    static int nextShareTotal(long total, boolean creating) {
        require(total >= 0 && total <= TOTAL_SHARES, "Quota de partage invalide.");
        if (creating && total == TOTAL_SHARES) throw new QuotaExceeded("Quota de liens atteint.");
        return (int) total + (creating ? 1 : 0);
    }

    static void require(boolean test, String error) {
        if (!test) throw new IllegalArgumentException(error);
    }
}
