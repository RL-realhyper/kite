package org.chromium.chrome.browser.kite;

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.net.wifi.WifiManager;
import android.os.Build;

import org.chromium.base.ApplicationState;
import org.chromium.base.ApplicationStatus;
import org.chromium.base.ContextUtils;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;

@NullMarked
class KiteNearby {
    private static final String LOCAL_NETWORK = "android.permission.ACCESS_LOCAL_NETWORK";
    private static final int ASKS_FROM_SDK = 37;
    private static final int REQUEST_CODE = 4184;

    private static final ApplicationStatus.ApplicationStateListener sListener =
            state -> update();
    private static WifiManager.@Nullable MulticastLock sLock;
    private static boolean sWanted;
    private static boolean sAsked;

    private KiteNearby() {}

    static void look(boolean wanted) {
        if (sWanted == wanted) return;
        sWanted = wanted;
        if (wanted) {
            ApplicationStatus.registerApplicationStateListener(sListener);
            askOnce();
        } else {
            ApplicationStatus.unregisterApplicationStateListener(sListener);
        }
        update();
    }

    private static void update() {
        boolean listen =
                sWanted
                        && ApplicationStatus.getStateForApplication()
                                == ApplicationState.HAS_RUNNING_ACTIVITIES;
        if (listen && sLock == null) {
            Context context = ContextUtils.getApplicationContext();
            WifiManager wifi = (WifiManager) context.getSystemService(Context.WIFI_SERVICE);
            if (wifi == null) return;
            sLock = wifi.createMulticastLock("kite-sync");
            sLock.setReferenceCounted(false);
            sLock.acquire();
        } else if (!listen && sLock != null) {
            sLock.release();
            sLock = null;
        }
    }

    private static void askOnce() {
        if (sAsked || Build.VERSION.SDK_INT < ASKS_FROM_SDK) return;
        Activity activity = ApplicationStatus.getLastTrackedFocusedActivity();
        if (activity == null
                || activity.checkSelfPermission(LOCAL_NETWORK)
                        == PackageManager.PERMISSION_GRANTED) {
            return;
        }
        sAsked = true;
        activity.requestPermissions(new String[] {LOCAL_NETWORK}, REQUEST_CODE);
    }
}
