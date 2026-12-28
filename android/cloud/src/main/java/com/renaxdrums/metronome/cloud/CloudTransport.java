package com.renaxdrums.metronome.cloud;

import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import com.google.android.gms.tasks.Task;
import com.google.firebase.firestore.FirebaseFirestoreException;
import org.json.JSONObject;
import org.json.JSONTokener;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** A separate, origin-locked document-lifetime port. Never exposes raw SDK objects or tokens. */
final class CloudTransport {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    static final String DOCUMENT = ORIGIN + "/app/index.html";
    private static final long ASSEMBLY_MS = 30_000L, OPERATION_MS = 150_000L;
    private static final long SAFE_INTEGER = 9007199254740991L;
    private static NativeFirestore firestore; // one process instance; initialized after NativeAuth
    private final CloudMainActivity activity;
    private final WebView view;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService codec = Executors.newSingleThreadExecutor();
    private WebMessagePort port, peer;
    private boolean closed;
    private CloudWire.Assembly assembly;
    private Request active;
    private final Runnable assemblyTimeout = this::close;

    private static final class Request {
        final String id;
        final long deadline = SystemClock.elapsedRealtime() + OPERATION_MS;
        String uid;
        long generation;
        boolean scoped, authOperation, replying, sending;
        Runnable timeout;
        Request(String id) { this.id = id; }
    }

    CloudTransport(CloudMainActivity activity, WebView view) {
        this.activity = activity; this.view = view;
    }

    private boolean live() {
        return !closed && !activity.isDestroyed() && !activity.isFinishing() && DOCUMENT.equals(view.getUrl());
    }

    void install() {
        if (!live()) { close(); return; }
        try {
            String nonce = UUID.randomUUID().toString();
            WebMessagePort[] channels = view.createWebMessageChannel();
            port = channels[0];
            peer = channels[1];
            port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                @Override public void onMessage(WebMessagePort sender, WebMessage message) {
                    if (!live() || sender != port) { close(); return; }
                    try {
                        WebMessagePort[] transferred = message.getPorts();
                        if (transferred != null && transferred.length != 0) {
                            for (WebMessagePort extra : transferred) closePort(extra);
                            close(); return;
                        }
                        receive(message.getData());
                    } catch (Exception malformed) { close(); }
                }
            });
            // Restrict both the injected nonce and the transferred port to the committed top document.
            String script = "(location.href===" + JSONObject.quote(DOCUMENT)
                    + "&&window===window.top&&typeof window.__renaxCloudAcceptNonce==='function'"
                    + "&&window.__renaxCloudAcceptNonce(" + JSONObject.quote(nonce) + "))===true";
            view.evaluateJavascript(script, result -> {
                if (!live() || !"true".equals(result) || peer == null) { close(); return; }
                try {
                    view.postWebMessage(new WebMessage("renax-cloud:" + nonce,
                            new WebMessagePort[]{peer}), Uri.parse(ORIGIN));
                    peer = null; // ownership has been transferred
                } catch (RuntimeException error) { close(); }
            });
        } catch (RuntimeException error) { close(); }
    }

    private void receive(String raw) throws Exception {
        CloudWire.boundedJson(raw, CloudWire.FRAME_LIMIT, 2);
        JSONObject frame = parse(raw);
        String kind = string(frame, "kind"), id = string(frame, "id");
        CloudWire.require(CloudWire.id(id));
        int seq = (int) number(frame, "seq", 0, CloudWire.REQUEST_LIMIT);
        switch (kind) {
            case "begin":
                fields(frame, "kind","id","len","seq");
                CloudWire.require(assembly == null && active == null && seq == 0);
                assembly = new CloudWire.Assembly(id, (int)number(frame,"len",1,CloudWire.REQUEST_LIMIT));
                main.postDelayed(assemblyTimeout, ASSEMBLY_MS);
                return;
            case "chunk":
                fields(frame, "kind","id","seq","data");
                CloudWire.require(assembly != null && active == null);
                assembly.chunk(id, seq, string(frame,"data"));
                return;
            case "end":
                fields(frame, "kind","id","seq");
                CloudWire.require(assembly != null && active == null);
                String payload = assembly.finish(id, seq);
                assembly = null;
                main.removeCallbacks(assemblyTimeout);
                Request request = new Request(id);
                active = request;
                request.timeout = () -> deadline(request);
                main.postDelayed(request.timeout, OPERATION_MS);
                codec.execute(() -> decode(request, payload));
                return;
            default: throw new IllegalArgumentException("cloud/invalid-request");
        }
    }

    private void decode(Request request, String payload) {
        try {
            CloudWire.boundedJson(payload, CloudWire.REQUEST_LIMIT, 4);
            JSONObject json = parse(payload);
            fields(json, "op","args");
            String op = string(json, "op");
            JSONObject args = json.getJSONObject("args");
            main.post(() -> dispatch(request, op, args));
        } catch (Exception error) {
            main.post(() -> respond(request, null, "cloud/invalid-request"));
        }
    }

    private void dispatch(Request r, String op, JSONObject args) {
        if (!pending(r)) return;
        try {
            NativeAuth auth = NativeAuth.get();
            if (authOp(op)) {
                if (!validAuthArgs(op,args)) { respond(r,null,"cloud/invalid-request"); return; }
                r.authOperation = true;
                auth.dispatch(activity, op, args, (result,error) -> {
                    if (!pending(r)) return;
                    if (result != null && result.optLong("generation",-1) != auth.generation()) {
                        respond(r,null,"cloud/stale-session"); return;
                    }
                    // Capture the settled snapshot generation and do not send a stale snapshot.
                    if (result != null) {
                        r.scoped = true; r.uid = auth.currentUid(); r.generation = auth.generation();
                    }
                    respond(r,result,authError(error));
                });
                return;
            }
            if (!firestoreOp(op)) { respond(r,null,"cloud/invalid-request"); return; }
            r.uid = nullableString(args,"uid");
            r.generation = number(args,"generation",0,SAFE_INTEGER);
            r.scoped = true;
            if (!sameSession(r) || (r.uid == null && !"readShare".equals(op))) {
                respond(r,null,"cloud/stale-session"); return;
            }
            Task<Map<String,Object>> task;
            if (firestore == null) firestore = new NativeFirestore(auth);
            switch (op) {
                case "listRecords":
                    fields(args,"uid","generation","afterId","pageSize");
                    // One record guarantees the escaped JSON response remains inside the wire cap.
                    task = firestore.listRecords(r.uid,nullableString(args,"afterId"),(int)number(args,"pageSize",1,1));
                    break;
                case "writeRecord":
                    fields(args,"uid","generation","id","expectedRevision","payload","deleted","operationId","device");
                    task = firestore.writeRecord(r.uid,string(args,"id"),number(args,"expectedRevision",0,SAFE_INTEGER),
                            nullableString(args,"payload"),bool(args,"deleted"),string(args,"operationId"),string(args,"device"));
                    break;
                case "readShare":
                    fields(args,"uid","generation","token");
                    task = firestore.readShare(r.uid,string(args,"token")); break;
                case "listOwnedShares":
                    fields(args,"uid","generation","afterId","pageSize");
                    task = firestore.listOwnedShares(r.uid,nullableString(args,"afterId"),(int)number(args,"pageSize",1,8));
                    break;
                case "createShare":
                    fields(args,"uid","generation","token","profileId","payload");
                    task = firestore.createShare(r.uid,string(args,"token"),string(args,"profileId"),string(args,"payload")); break;
                case "changeShare":
                    fields(args,"uid","generation","token","profileId","payload","revoke");
                    task = firestore.changeShare(r.uid,string(args,"token"),string(args,"profileId"),nullableString(args,"payload"),bool(args,"revoke")); break;
                default: throw new IllegalArgumentException();
            }
            task.addOnCompleteListener(result -> {
                if (!pending(r)) return;
                if (!sameSession(r)) { respond(r,null,"cloud/stale-session"); return; }
                if (!result.isSuccessful()) { respond(r,null,cloudError(result.getException())); return; }
                respond(r,result.getResult(),null);
            });
        } catch (IllegalStateException unavailable) {
            respond(r,null,"cloud/unavailable");
        } catch (Exception malformed) {
            respond(r,null,"cloud/invalid-request");
        }
    }

    private boolean pending(Request request) {
        if (!live() || active != request || request.replying) return false;
        if (SystemClock.elapsedRealtime() >= request.deadline) { deadline(request); return false; }
        return true;
    }

    private boolean sameSession(Request r) {
        try {
            NativeAuth auth = NativeAuth.get();
            return (r.authOperation || !auth.isBusy()) && auth.generation() == r.generation && Objects.equals(r.uid,auth.currentUid());
        } catch (RuntimeException unavailable) { return false; }
    }

    private void deadline(Request request) {
        if (!live() || active != request) return;
        // Never allow a late acknowledgement to the calling scope. Uncertain writes remain in its outbox.
        // If a response has begun, its framing cannot be overwritten: close instead.
        if (request.sending) { close(); return; }
        try {
            String payload = envelope(JSONObject.NULL,"cloud/deadline");
            post(new JSONObject().put("kind","begin").put("id",request.id).put("len",payload.length()).put("seq",0));
            post(new JSONObject().put("kind","chunk").put("id",request.id).put("seq",1).put("data",payload));
            post(new JSONObject().put("kind","end").put("id",request.id).put("seq",2));
            main.removeCallbacks(request.timeout);
            active = null;
            if (request.authOperation) try { NativeAuth.get().cancelInteractive(activity); } catch (RuntimeException ignored) {}
        } catch (Exception failure) { close(); }
    }

    private void respond(Request r, Object result, String error) {
        if (!pending(r)) return;
        if (r.scoped && !sameSession(r)) { result = null; error = "cloud/stale-session"; r.scoped = false; }
        r.replying = true;
        final Object value = result;
        final String failure = error;
        codec.execute(() -> {
            String data;
            try {
                Object json = value == null ? JSONObject.NULL : (value instanceof Map ? new JSONObject((Map<?,?>)value) : value);
                data = envelope(json,failure);
                if (data.length() > CloudWire.RESPONSE_LIMIT) data = envelope(JSONObject.NULL,"cloud/internal");
            } catch (Exception invalidResult) {
                try { data = envelope(JSONObject.NULL,"cloud/internal"); }
                catch (Exception impossible) { main.post(this::close); return; }
            }
            final String payload = data;
            main.post(() -> transmit(r,payload));
        });
    }

    private void transmit(Request r, String payload) {
        if (active != r || closed) return;
        if (!canSend(r)) { deadline(r); return; }
        // Scope may move during serialization. Do not send even the first chunk in that case.
        if (r.scoped && !sameSession(r)) {
            try { payload = envelope(JSONObject.NULL,"cloud/stale-session"); r.scoped = false; }
            catch (Exception impossible) { close(); return; }
        }
        try {
            r.sending = true;
            post(new JSONObject().put("kind","begin").put("id",r.id).put("len",payload.length()).put("seq",0));
            sendChunks(r,payload,0,1);
        } catch (Exception failure) { close(); }
    }

    private boolean canSend(Request r) {
        return live() && active == r && SystemClock.elapsedRealtime() < r.deadline && port != null;
    }

    private void sendChunks(Request r, String payload, int start, int seq) {
        if (active != r || closed) return;
        if (!canSend(r) || (r.scoped && !sameSession(r))) { close(); return; }
        try {
            if (start == payload.length()) {
                post(new JSONObject().put("kind","end").put("id",r.id).put("seq",seq));
                main.removeCallbacks(r.timeout);
                active = null;
                return;
            }
            int end = CloudWire.nextEnd(payload,start);
            post(new JSONObject().put("kind","chunk").put("id",r.id).put("seq",seq).put("data",payload.substring(start,end)));
            main.post(() -> sendChunks(r,payload,end,seq+1));
        } catch (Exception invalid) { close(); }
    }

    private void post(JSONObject frame) {
        String data = frame.toString();
        CloudWire.require(data.length() <= CloudWire.FRAME_LIMIT);
        port.postMessage(new WebMessage(data));
    }

    private static String envelope(Object value, String error) throws Exception {
        return new JSONObject().put("ok",error == null).put("result",error == null ? value : JSONObject.NULL)
                .put("error",error == null ? JSONObject.NULL : error).toString();
    }

    void close() {
        if (closed) return;
        closed = true;
        main.removeCallbacksAndMessages(null);
        closePort(port); closePort(peer); port = null; peer = null;
        assembly = null; active = null;
        codec.shutdownNow();
        try { NativeAuth.get().cancelInteractive(activity); } catch (RuntimeException ignored) {}
    }

    private static void closePort(WebMessagePort value) {
        if (value != null) try { value.close(); } catch (RuntimeException ignored) {}
    }

    private static JSONObject parse(String raw) throws Exception {
        JSONTokener tokener = new JSONTokener(raw);
        Object value = tokener.nextValue();
        CloudWire.require(value instanceof JSONObject && tokener.nextClean() == 0);
        return (JSONObject)value;
    }
    private static String string(JSONObject object,String key) throws Exception {
        Object value = object.get(key); CloudWire.require(value instanceof String); return (String)value;
    }
    private static String nullableString(JSONObject object,String key) throws Exception {
        Object value = object.get(key); if (value == JSONObject.NULL) return null;
        CloudWire.require(value instanceof String); return (String)value;
    }
    private static boolean bool(JSONObject object,String key) throws Exception {
        Object value = object.get(key); CloudWire.require(value instanceof Boolean); return (Boolean)value;
    }
    private static long number(JSONObject object,String key,long min,long max) throws Exception {
        Object value = object.get(key);
        CloudWire.require(value instanceof Integer || value instanceof Long);
        long number = ((Number)value).longValue();
        CloudWire.require(number >= min && number <= max); return number;
    }
    private static void fields(JSONObject object,String... keys) {
        CloudWire.require(object.length() == keys.length);
        for (String key : keys) CloudWire.require(object.has(key));
    }
    private static boolean authOp(String op) {
        switch(op) {
            case "status": case "signInEmail": case "createEmail": case "googleSignIn": case "googleLink":
            case "resetPassword": case "verifyEmail": case "refreshAccount": case "signOut": case "deleteAccount": return true;
            default: return false;
        }
    }
    private static boolean validAuthArgs(String op, JSONObject args) throws Exception {
        switch(op) {
            case "signInEmail":case "createEmail": fields(args,"email","password","remember");
                bool(args,"remember");
                return string(args,"email").length() <= 320 && string(args,"password").length() <= 4096;
            case "googleSignIn": fields(args,"remember"); bool(args,"remember"); return true;
            case "resetPassword": fields(args,"email"); return string(args,"email").length() <= 320;
            default: fields(args); return true;
        }
    }
    private static boolean firestoreOp(String op) {
        switch(op) {
            case "listRecords":case "writeRecord":case "readShare":case "listOwnedShares":case "createShare":case "changeShare":return true;
            default:return false;
        }
    }
    private static String authError(String error) {
        if (error == null) return null;
        return error.matches("auth/[a-z0-9-]{1,60}") ? error : "cloud/internal";
    }
    private static String cloudError(Exception error) {
        if (FirestoreContract.quotaExceeded(error)) return "cloud/resource-exhausted";
        for (Throwable cause=error;cause!=null;cause=cause.getCause()) {
            if (cause instanceof FirebaseFirestoreException) {
                switch (((FirebaseFirestoreException)cause).getCode()) {
                    case PERMISSION_DENIED: case UNAUTHENTICATED: return "cloud/permission-denied";
                    case RESOURCE_EXHAUSTED: return "cloud/resource-exhausted";
                    case UNAVAILABLE: case DEADLINE_EXCEEDED: return "cloud/network";
                    case INVALID_ARGUMENT: return "cloud/invalid-request";
                    default: return "cloud/unavailable";
                }
            }
            if ("auth/app-check-unavailable".equals(cause.getMessage())) return "cloud/app-check-unavailable";
            if (cause.getCause() == cause) break;
        }
        return "cloud/unavailable";
    }
}
