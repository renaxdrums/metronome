package com.renaxdrums.metronome.cloud;

/** JDK-only negative/positive contract checks; no SDK, Android or backend. */
public final class FirestoreContractTest {
    private static int count;
    private static void pass(Runnable work) { work.run(); count++; }
    private static void fail(Runnable work) {
        try { work.run(); }
        catch (IllegalArgumentException | IllegalStateException expected) { count++; return; }
        throw new AssertionError("Expected rejection");
    }
    private static void quota(Runnable work) {
        try { work.run(); }
        catch (FirestoreContract.QuotaExceeded expected) {
            if (!FirestoreContract.quotaExceeded(new IllegalStateException("wrapper",expected)))
                throw new AssertionError("Wrapped quota classification lost");
            count++; return;
        }
        throw new AssertionError("Expected quota exhaustion");
    }
    private static void eq(long actual, long expected) {
        if (actual != expected) throw new AssertionError(actual + " != " + expected);
        count++;
    }
    public static void main(String[] args) {
        pass(() -> FirestoreContract.uid("user"));
        fail(() -> FirestoreContract.uid("alice/records"));
        fail(() -> FirestoreContract.uid(null));
        pass(() -> FirestoreContract.recordId("catalog"));
        pass(() -> FirestoreContract.recordId("profile_%5B%22default%22%5D"));
        pass(() -> FirestoreContract.recordId("song_%5B%22a%2Fb%22%2C%22c%22%5D"));
        fail(() -> FirestoreContract.recordId("users/user/records/catalog"));
        fail(() -> FirestoreContract.recordId("song_%5B%22foo%XX%22%5D"));
        fail(() -> FirestoreContract.recordId("song_%5B/other%5D"));
        fail(() -> FirestoreContract.recordId("__proto__"));
        pass(() -> FirestoreContract.recordId("song_%5B" + "a".repeat(1489) + "%5D"));
        fail(() -> FirestoreContract.recordId("song_%5B" + "a".repeat(1490) + "%5D"));
        pass(() -> FirestoreContract.shareId("0123456789abcdef0123456789abcdef"));
        fail(() -> FirestoreContract.shareId("0123456789abcdef0123456789abcde/"));
        pass(() -> FirestoreContract.operation("01999999-1234-7abc-abcd-0123456789ab"));
        fail(() -> FirestoreContract.operation("../x"));
        eq(FirestoreContract.modifiedAt("00000000-0064-7000-a000-000000000000", null), 100);
        eq(FirestoreContract.modifiedAt("00000000-0064-4000-a000-000000000000", 81L), 81);
        pass(() -> FirestoreContract.sameSession("alice", 9, "alice", 9, false));
        pass(() -> FirestoreContract.sameSession(null, 9, null, 9, false));
        fail(() -> FirestoreContract.sameSession("alice", 9, "bob", 10, false));
        fail(() -> FirestoreContract.sameSession("alice", 9, "alice", 10, false));
        fail(() -> FirestoreContract.sameSession(null, 9, null, 9, true));
        fail(() -> FirestoreContract.sameSession("alice", 9, null, 9, false));
        pass(() -> FirestoreContract.payload("{\"name\":\"a \\\"b\\\" é\",\"arr\":[1,true,false,null,{},-2.5e+4]}"));
        fail(() -> FirestoreContract.payload("{a: 1}"));
        fail(() -> FirestoreContract.payload("{\"a\": 01}"));
        fail(() -> FirestoreContract.payload("{\"a\": [1,]}"));
        fail(() -> FirestoreContract.payload("{\"a\": 1} tail"));
        fail(() -> FirestoreContract.payload("{\"a\": \"\\z\"}"));
        fail(() -> FirestoreContract.payload("{\"a\":" + "[".repeat(32) + "0" + "]".repeat(32) + "}"));
        fail(() -> FirestoreContract.payload("{\"a\":\"" + "a".repeat(800_000) + "\"}"));
        fail(() -> FirestoreContract.payload("{\"a\":\"" + "中".repeat(400_000) + "\"}"));
        eq(FirestoreContract.nextRevision(0), 1);
        fail(() -> FirestoreContract.nextRevision(FirestoreContract.MAX_JS_INTEGER));
        eq(FirestoreContract.pageSize(8), 8);
        fail(() -> FirestoreContract.pageSize(9));
        if (!FirestoreContract.resetBudget(true, 1000, 61000)) throw new AssertionError("Budget reset");
        count++;
        if (FirestoreContract.resetBudget(true, 1000, 60999)) throw new AssertionError("Premature budget reset");
        count++;
        eq(FirestoreContract.nextCount(false, 119, 120), 120);
        fail(() -> FirestoreContract.nextCount(false, 120, 120));
        eq(FirestoreContract.nextCount(true, 120, 120), 1);
        eq(FirestoreContract.nextShareTotal(99, true), 100);
        eq(FirestoreContract.nextShareTotal(100, false), 100);
        quota(() -> FirestoreContract.nextShareTotal(100, true));
        quota(() -> FirestoreContract.nextCount(false, 60, 60));
        if (FirestoreContract.quotaExceeded(new IllegalStateException("account busy"))) throw new AssertionError("Incorrect quota classification");
        count++;
        System.out.println("FirestoreContract " + count + " checks passed");
    }
}
