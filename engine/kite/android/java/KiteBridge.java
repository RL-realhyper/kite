package org.chromium.chrome.browser.kite;

import org.jni_zero.CalledByNative;
import org.jni_zero.JniType;
import org.jni_zero.NativeMethods;

import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.content_public.browser.WebContents;

@NullMarked
public class KiteBridge {
    private KiteBridge() {}

    public static int blockedOnPage(@Nullable WebContents contents) {
        return contents == null ? 0 : KiteBridgeJni.get().blockedOnPage(contents);
    }

    public static void blockElement(@Nullable WebContents contents) {
        if (contents != null) KiteBridgeJni.get().blockElement(contents);
    }

    @CalledByNative
    private static void onBlockedChanged() {
        KiteShield.onBlockedChanged();
    }

    @CalledByNative
    private static @JniType("std::string") String lock(@JniType("std::string") String opened) {
        return KiteVault.lock(opened);
    }

    @CalledByNative
    private static @JniType("std::string") String open(@JniType("std::string") String locked) {
        return KiteVault.open(locked);
    }

    @CalledByNative
    private static void lookNearby(boolean wanted) {
        KiteNearby.look(wanted);
    }

    @NativeMethods
    interface Natives {
        int blockedOnPage(WebContents contents);

        void blockElement(WebContents contents);
    }
}
