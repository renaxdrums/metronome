package com.renaxdrums.metronome.cloud;

import android.app.Application;
import android.util.Log;

/** Used only by the explicit Android cloud build. Keep the offline application operable. */
public final class CloudApplication extends Application {
    @Override public void onCreate() {
        super.onCreate();
        try {
            NativeAuth.initialize(this);
        } catch (RuntimeException error) {
            // Do not log configuration values or raw Firebase exceptions.
            Log.e("RenaxCloud", "Native cloud unavailable; local mode preserved.");
        }
    }
}
