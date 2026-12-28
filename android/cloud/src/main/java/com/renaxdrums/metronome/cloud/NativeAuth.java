package com.renaxdrums.metronome.cloud;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.CancellationSignal;
import android.os.Looper;

import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import androidx.core.content.ContextCompat;

import com.google.android.gms.tasks.Task;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseNetworkException;
import com.google.firebase.FirebaseTooManyRequestsException;
import com.google.firebase.appcheck.FirebaseAppCheck;
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory;
import com.google.firebase.auth.AuthCredential;
import com.google.firebase.auth.AuthResult;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.GoogleAuthProvider;
import com.google.firebase.auth.UserInfo;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.lang.ref.WeakReference;
import java.util.Objects;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executor;

/** Android cloud-only service. Never return credentials, Firebase tokens or raw exceptions. */
public final class NativeAuth {
    private static final String PROJECT = "renax-metronome";
    private static final String PACKAGE = "com.renaxdrums.metronome";
    private static final String REMEMBER = "remember";
    private static NativeAuth instance;

    public interface Callback { void complete(JSONObject result, String error); }
    public interface StateListener { void changed(JSONObject state); }

    private final FirebaseApp app;
    private final FirebaseAppCheck appCheck;
    private final FirebaseAuth auth;
    private final CredentialManager credentialManager;
    private final SharedPreferences preferences;
    private final Executor main;
    private final String webClientId;
    private final CopyOnWriteArrayList<StateListener> listeners = new CopyOnWriteArrayList<>();
    private volatile long generation;
    private volatile boolean busy;
    private volatile boolean storageFault;
    private String observedUid;
    private Pending pending;
    private Callback queuedSignout;

    private static final class Pending {
        final Callback callback;
        final String expectedUid;
        final boolean remember;
        boolean cancelled;
        CancellationSignal credentialSignal;
        WeakReference<Activity> activity;
        Pending(Callback callback, String expectedUid, boolean remember) {
            this.callback = callback;
            this.expectedUid = expectedUid;
            this.remember = remember;
        }
    }

    public static synchronized NativeAuth initialize(Context context) {
        requireMain();
        if (instance == null) instance = new NativeAuth(context.getApplicationContext());
        return instance;
    }

    public static synchronized NativeAuth get() {
        if (instance == null) throw new IllegalStateException("auth/not-configured");
        return instance;
    }

    private NativeAuth(Context context) {
        if (!PACKAGE.equals(context.getPackageName())) throw new IllegalStateException("auth/not-configured");
        app = FirebaseApp.initializeApp(context);
        if (app == null || !PROJECT.equals(app.getOptions().getProjectId())) {
            throw new IllegalStateException("auth/not-configured");
        }
        int resource = context.getResources().getIdentifier("default_web_client_id", "string", PACKAGE);
        if (resource == 0) throw new IllegalStateException("auth/not-configured");
        webClientId = context.getString(resource);
        if (!webClientId.endsWith(".apps.googleusercontent.com")) throw new IllegalStateException("auth/not-configured");
        // Install before acquiring any Auth or Firestore component. Do not use a debug provider.
        appCheck = FirebaseAppCheck.getInstance(app);
        appCheck.installAppCheckProviderFactory(PlayIntegrityAppCheckProviderFactory.getInstance(), true);
        auth = FirebaseAuth.getInstance(app);
        credentialManager = CredentialManager.create(context);
        main = ContextCompat.getMainExecutor(context);
        preferences = context.getSharedPreferences("renax.native.auth.v1", Context.MODE_PRIVATE);
        // Android Auth persists by default. An explicit non-remembered session is process-only.
        // This runs once per process, before any consumer may observe the Firebase user.
        if (!preferences.getBoolean(REMEMBER, false)) auth.signOut();
        observedUid = rawUid();
        auth.addAuthStateListener(ignored -> {
            String uid = rawUid();
            if (!Objects.equals(observedUid, uid)) {
                observedUid = uid;
                generation++;
            }
            if (!busy) publish();
        });
    }

    public FirebaseApp app() { return app; }
    public FirebaseAuth firebaseAuth() { return auth; }
    public FirebaseAppCheck appCheck() { return appCheck; }
    public long generation() { return generation; }
    public boolean isBusy() { return busy || storageFault; }
    public String currentUid() { return isBusy() ? null : rawUid(); }
    private String rawUid() { FirebaseUser user = auth.getCurrentUser(); return user == null ? null : user.getUid(); }

    /** Local readiness gate only; genuine server enforcement is an independent release gate. */
    public Task<Void> verifyAppCheck() {
        // Cached valid token if available; the SDK refreshes it. No token is exposed to the bridge.
        return appCheck.getAppCheckToken(false).continueWith(task -> {
            if (!task.isSuccessful() || task.getResult() == null
                    || task.getResult().getToken().isEmpty()
                    || task.getResult().getExpireTimeMillis() <= System.currentTimeMillis()) {
                throw new IllegalStateException("auth/app-check-unavailable");
            }
            return null;
        });
    }

    public void addListener(StateListener listener) { requireMain(); listeners.addIfAbsent(listener); listener.changed(snapshot()); }
    public void removeListener(StateListener listener) { requireMain(); listeners.remove(listener); }
    private void publish() {
        for (StateListener listener : listeners) {
            try { listener.changed(snapshot()); } catch (RuntimeException ignored) { /* isolate UI listeners */ }
        }
    }

    public JSONObject snapshot() {
        requireMain();
        JSONObject state = new JSONObject();
        FirebaseUser user = isBusy() ? null : auth.getCurrentUser();
        try {
            state.put("busy", busy);
            state.put("available", !storageFault);
            state.put("generation", generation);
            state.put("remember", preferences.getBoolean(REMEMBER, false));
            state.put("account", JSONObject.NULL);
            if (user != null) {
                JSONObject account = new JSONObject();
                account.put("uid", user.getUid());
                account.put("email", user.getEmail() == null ? JSONObject.NULL : user.getEmail());
                account.put("emailVerified", user.isEmailVerified());
                JSONArray providers = new JSONArray();
                for (UserInfo info : user.getProviderData()) {
                    String provider = info.getProviderId();
                    if ("google.com".equals(provider) || "password".equals(provider)) {
                        providers.put(new JSONObject().put("providerId", provider));
                    }
                }
                account.put("providerData", providers);
                state.put("account", account);
            }
        } catch (JSONException impossible) { throw new IllegalStateException("auth/invalid-response"); }
        return state;
    }

    /** All commands must originate from the authenticated native message-port controller. */
    public void dispatch(Activity activity, String op, JSONObject args, Callback callback) {
        requireMain();
        if (callback == null) throw new IllegalArgumentException("auth/invalid-request");
        if ("status".equals(op)) { callback.complete(snapshot(), null); return; }
        if ("signOut".equals(op)) { signOut(callback); return; }
        if (isBusy()) { callback.complete(null, storageFault ? "auth/local-storage" : "auth/busy"); return; }
        if (args == null) args = new JSONObject();
        switch (op == null ? "" : op) {
            case "signInEmail": case "createEmail": {
                String email = string(args, "email", 320).trim();
                String password = string(args, "password", 4096);
                if (rawUid() != null || email.isEmpty() || password.isEmpty()) { fail(callback, "auth/invalid-request"); return; }
                boolean create = "createEmail".equals(op);
                beginLogin(args.optBoolean("remember", false), callback, p -> {
                    Task<AuthResult> task = create ? auth.createUserWithEmailAndPassword(email, password)
                            : auth.signInWithEmailAndPassword(email, password);
                    task.addOnCompleteListener(main, result -> finishLogin(p, result, create));
                });
                break;
            }
            case "googleSignIn": case "googleLink": {
                boolean link = "googleLink".equals(op);
                String uid = rawUid();
                if (activity == null || activity.isFinishing() || activity.isDestroyed() || link != (uid != null)) { fail(callback, "auth/invalid-request"); return; }
                boolean remember = link ? preferences.getBoolean(REMEMBER, false) : args.optBoolean("remember", false);
                WeakReference<Activity> owner = new WeakReference<>(activity);
                if (link) begin(uid, remember, callback, p -> launchGoogle(p, owner.get(), true));
                else beginLogin(remember, callback, p -> launchGoogle(p, owner.get(), false));
                break;
            }
            case "resetPassword": {
                String email = string(args, "email", 320).trim();
                if (rawUid() != null || email.isEmpty()) { fail(callback, "auth/invalid-request"); return; }
                begin(null, false, callback, p -> auth.sendPasswordResetEmail(email).addOnCompleteListener(main, task -> {
                    // Do not leak whether an account exists on a project without enumeration protection.
                    String code = errorCode(task.getException());
                    finish(p, task.isSuccessful() || "auth/user-not-found".equals(code) ? null : code, null);
                }));
                break;
            }
            case "verifyEmail": case "refreshAccount": {
                FirebaseUser user = auth.getCurrentUser();
                if (user == null) { fail(callback, "auth/not-signed-in"); return; }
                boolean refresh = "refreshAccount".equals(op);
                begin(user.getUid(), preferences.getBoolean(REMEMBER, false), callback, p -> {
                    Task<Void> task = refresh ? user.reload() : user.sendEmailVerification();
                    task.addOnCompleteListener(main, result -> finish(p, result.isSuccessful() ? null : errorCode(result.getException()), null));
                });
                break;
            }
            case "deleteAccount": // Requires share revocation and enabled erasure backend, not an Auth-only action.
                fail(callback, "auth/deletion-unavailable"); break;
            default: fail(callback, "auth/unsupported-command");
        }
    }

    private interface Operation { void run(Pending p); }
    private void beginLogin(boolean remember, Callback callback, Operation operation) {
        // Persist false BEFORE sign-in, so process death cannot accidentally retain an opted-out account.
        if (!preferences.edit().putBoolean(REMEMBER, false).commit()) { fail(callback, "auth/local-storage"); return; }
        begin(null, remember, callback, operation);
    }
    private void begin(String expectedUid, boolean remember, Callback callback, Operation operation) {
        Pending p = new Pending(callback, expectedUid, remember);
        pending = p;
        busy = true;
        generation++;
        publish();
        try { verifyAppCheck().addOnCompleteListener(main, task -> {
            if (pending != p) return;
            if (p.cancelled) { finish(p, "auth/cancelled", null); return; }
            if (!task.isSuccessful()) { finish(p, "auth/app-check-unavailable", null); return; }
            if (!Objects.equals(p.expectedUid, rawUid())) { finish(p, "auth/session-changed", null); return; }
            try { operation.run(p); } catch (RuntimeException e) { finish(p, errorCode(e), null); }
        }); } catch (RuntimeException e) { finish(p, "auth/app-check-unavailable", null); }
    }

    private void launchGoogle(Pending p, Activity owner, boolean link) {
        if (owner == null || owner.isDestroyed() || owner.isFinishing()) { finish(p, "auth/cancelled", null); return; }
        // The explicit Google button uses the dedicated Sign in with Google option; no auto-selection.
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(webClientId).build();
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
        p.credentialSignal = new CancellationSignal();
        p.activity = new WeakReference<>(owner);
        credentialManager.getCredentialAsync(owner, request, p.credentialSignal, main,
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override public void onResult(GetCredentialResponse result) {
                        if (pending != p) return;
                        p.credentialSignal = null;
                        p.activity = null;
                        if (p.cancelled || !Objects.equals(p.expectedUid, rawUid())) {
                            finish(p, "auth/cancelled", null); return;
                        }
                        try {
                            Credential credential = result.getCredential();
                            if (!(credential instanceof CustomCredential)
                                    || !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                                finish(p, "auth/invalid-credential", null); return;
                            }
                            GoogleIdTokenCredential google = GoogleIdTokenCredential.createFrom(credential.getData());
                            AuthCredential nativeCredential = GoogleAuthProvider.getCredential(google.getIdToken(), null);
                            FirebaseUser prior = auth.getCurrentUser();
                            if (link && (prior == null || !prior.getUid().equals(p.expectedUid))) {
                                finish(p, "auth/session-changed", null); return;
                            }
                            Task<AuthResult> task = link ? prior.linkWithCredential(nativeCredential) : auth.signInWithCredential(nativeCredential);
                            task.addOnCompleteListener(main, done -> finishLogin(p, done, false));
                        } catch (Exception e) { finish(p, "auth/invalid-credential", null); }
                    }
                    @Override public void onError(GetCredentialException e) {
                        if (pending != p) return;
                        p.credentialSignal = null;
                        p.activity = null;
                        finish(p, p.cancelled || e instanceof GetCredentialCancellationException ? "auth/cancelled"
                                : e instanceof NoCredentialException ? "auth/no-google-account" : "auth/google-unavailable", null);
                    }
                });
    }

    /** Call on Activity destruction. Never abandon an already-issued Firebase mutation. */
    public void cancelInteractive(Activity owner) {
        requireMain();
        Pending p = pending;
        if (p != null && p.credentialSignal != null && p.activity != null && p.activity.get() == owner) {
            p.cancelled = true;
            p.credentialSignal.cancel();
            // No Firebase mutation was sent at this phase. Ignore late credential callbacks.
            finish(p, "auth/cancelled", null);
        }
    }

    private void finishLogin(Pending p, Task<AuthResult> task, boolean sendVerification) {
        if (pending != p) return;
        if (p.cancelled) { finish(p, "auth/cancelled", null); return; }
        if (!task.isSuccessful()) { finish(p, errorCode(task.getException()), null); return; }
        FirebaseUser result = task.getResult() == null ? null : task.getResult().getUser();
        if (result == null || !result.getUid().equals(rawUid()) || p.expectedUid != null && !p.expectedUid.equals(result.getUid())) {
            auth.signOut(); finish(p, "auth/session-changed", null); return;
        }
        if (!preferences.edit().putBoolean(REMEMBER, p.remember).commit()) {
            storageFault = true; auth.signOut(); finish(p, "auth/local-storage", null); return;
        }
        if (sendVerification) {
            // Auth creation succeeded even if verification email cannot be sent. Do not imply account rollback.
            try { result.sendEmailVerification().addOnCompleteListener(main, sent -> finish(p, null,
                    sent.isSuccessful() ? null : "auth/verification-not-sent")); }
            catch (RuntimeException e) { finish(p, null, "auth/verification-not-sent"); }
        } else finish(p, null, null);
    }

    private void finish(Pending p, String error, String warning) {
        if (pending != p) return;
        pending = null;
        generation++;
        if (queuedSignout != null) {
            Callback signout = queuedSignout;
            queuedSignout = null;
            fail(p.callback, "auth/cancelled");
            clearSession(signout);
            return;
        }
        if (error != null && p.expectedUid == null && rawUid() != null) auth.signOut();
        observedUid = rawUid();
        busy = false;
        publish();
        if (error != null) { fail(p.callback, error); return; }
        JSONObject result = snapshot();
        try { if (warning != null) result.put("warning", warning); } catch (JSONException impossible) { throw new IllegalStateException("auth/invalid-response"); }
        complete(p.callback, result, null);
    }

    private void signOut(Callback callback) {
        if (queuedSignout != null || busy && pending == null) { fail(callback, "auth/busy"); return; }
        // Immediately block access, clear persistence and invalidate data requests, even if an SDK task is active.
        busy = true;
        generation++;
        if (!preferences.edit().putBoolean(REMEMBER, false).commit()) storageFault = true;
        if (pending != null) {
            Pending p = pending;
            queuedSignout = callback;
            p.cancelled = true;
            auth.signOut();
            publish();
            if (p.credentialSignal != null) {
                p.credentialSignal.cancel();
                finish(p, "auth/cancelled", null);
            }
            // If network mutation is already underway, wait for its callback, then sign out again.
            return;
        }
        publish();
        clearSession(callback);
    }

    private void clearSession(Callback callback) {
        auth.signOut();
        observedUid = null;
        storageFault = !preferences.edit().putBoolean(REMEMBER, false).commit();
        // Clearing provider session changes only credential selection, never account data.
        try {
            credentialManager.clearCredentialStateAsync(new ClearCredentialStateRequest(), null, main,
                    new CredentialManagerCallback<Void, ClearCredentialException>() {
                        @Override public void onResult(Void ignored) { finishSignout(callback, null); }
                        @Override public void onError(ClearCredentialException error) { finishSignout(callback, "auth/google-session-not-cleared"); }
                    });
        } catch (RuntimeException e) { finishSignout(callback, "auth/google-session-not-cleared"); }
    }

    private void finishSignout(Callback callback, String warning) {
        generation++;
        busy = false;
        publish();
        if (storageFault) { fail(callback, "auth/local-storage"); return; }
        JSONObject result = snapshot();
        try { if (warning != null) result.put("warning", warning); } catch (JSONException impossible) { throw new IllegalStateException("auth/invalid-response"); }
        complete(callback, result, null);
    }

    private static String string(JSONObject args, String key, int maxLength) {
        Object value = args.opt(key);
        return value instanceof String && ((String) value).length() <= maxLength ? (String) value : "";
    }
    private static String errorCode(Exception error) {
        if (error instanceof FirebaseNetworkException) return "auth/network-request-failed";
        if (error instanceof FirebaseTooManyRequestsException) return "auth/too-many-requests";
        if (error instanceof FirebaseAuthException) {
            String code = ((FirebaseAuthException) error).getErrorCode();
            switch (code) {
                case "ERROR_ACCOUNT_EXISTS_WITH_DIFFERENT_CREDENTIAL": return "auth/account-exists-with-different-credential";
                case "ERROR_CREDENTIAL_ALREADY_IN_USE": return "auth/credential-already-in-use";
                case "ERROR_EMAIL_ALREADY_IN_USE": return "auth/email-already-in-use";
                case "ERROR_PROVIDER_ALREADY_LINKED": return "auth/provider-already-linked";
                case "ERROR_REQUIRES_RECENT_LOGIN": return "auth/requires-recent-login";
                case "ERROR_OPERATION_NOT_ALLOWED": return "auth/operation-not-allowed";
                case "ERROR_USER_NOT_FOUND": return "auth/user-not-found";
                case "ERROR_INVALID_EMAIL": return "auth/invalid-email";
                case "ERROR_WEAK_PASSWORD": return "auth/weak-password";
                case "ERROR_USER_DISABLED": return "auth/user-disabled";
                case "ERROR_WRONG_PASSWORD": case "ERROR_INVALID_CREDENTIAL": return "auth/invalid-credential";
                default: return "auth/failed";
            }
        }
        return "auth/failed";
    }
    private static void complete(Callback callback, JSONObject result, String error) {
        try { callback.complete(result, error); } catch (RuntimeException ignored) { /* WebView/port may have gone away */ }
    }
    private static void fail(Callback callback, String code) { complete(callback, null, code); }
    private static void requireMain() {
        if (Looper.getMainLooper() != Looper.myLooper()) throw new IllegalStateException("auth/main-thread-required");
    }
}
