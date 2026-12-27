package com.renaxdrums.metronome.cloud;

import android.webkit.WebView;
import com.renaxdrums.metronome.MainActivity;

/** Gradle cloud variant only. The local APK never instantiates this Activity. */
public final class CloudMainActivity extends MainActivity {
    private CloudTransport cloud;

    @Override protected void onAssetPageStarted(WebView view) { closeCloud(); }

    @Override protected void onAssetPageFinished(WebView view) {
        if (cloud != null || !CloudTransport.DOCUMENT.equals(view.getUrl()) || isDestroyed() || isFinishing()) return;
        cloud = new CloudTransport(this, view);
        cloud.install();
    }

    private void closeCloud() {
        CloudTransport old = cloud;
        cloud = null;
        if (old != null) old.close();
    }

    @Override protected void onDestroy() {
        closeCloud();
        super.onDestroy();
    }
}
