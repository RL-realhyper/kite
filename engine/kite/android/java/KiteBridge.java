package org.chromium.chrome.browser.kite;

import org.jni_zero.CalledByNative;
import org.jni_zero.JniType;
import org.jni_zero.NativeMethods;

import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.tab.Tab;
import org.chromium.content_public.browser.WebContents;
import org.chromium.url.GURL;

@NullMarked
public class KiteBridge {
    private KiteBridge() {}

    public static int blockedOnPage(@Nullable WebContents contents) {
        return contents == null ? 0 : KiteBridgeJni.get().blockedOnPage(contents);
    }

    public static void blockElement(@Nullable WebContents contents) {
        if (contents != null) KiteBridgeJni.get().blockElement(contents);
    }

    static void takeScreenshot(@Nullable WebContents contents) {
        if (contents != null) KiteBridgeJni.get().takeScreenshot(contents);
    }

    static void rememberPage(@Nullable WebContents contents) {
        if (contents != null) KiteBridgeJni.get().rememberPage(contents);
    }

    public static boolean hasUpdate() {
        return KiteBridgeJni.get().hasUpdate();
    }

    static boolean vpnIsOn() {
        return KiteBridgeJni.get().vpnIsOn();
    }

    static void onInstallEnded(boolean worked) {
        KiteBridgeJni.get().onInstallEnded(worked);
    }

    static String containerName(@Nullable WebContents contents) {
        return contents == null ? "" : KiteBridgeJni.get().containerName(contents);
    }

    static int containerColor(@Nullable WebContents contents) {
        return contents == null ? 0 : KiteBridgeJni.get().containerColor(contents);
    }

    public static @Nullable WebContents contentsForLink(
            @Nullable Tab parent, GURL link, boolean hidden) {
        WebContents source = parent == null ? null : parent.getWebContents();
        return source == null
                ? null
                : KiteBridgeJni.get().contentsForLink(source, link.getSpec(), hidden);
    }

    @CalledByNative
    private static void openSettings(
            WebContents contents, @JniType("std::string") String screen) {
        KiteSettings.open(contents, screen);
    }

    @CalledByNative
    private static @JniType("std::string") String look() {
        return KiteSettings.look();
    }

    @CalledByNative
    private static void setLook(
            @JniType("std::string") String name, @JniType("std::string") String value) {
        KiteSettings.setLook(name, value);
    }

    @CalledByNative
    private static boolean isDefaultBrowser() {
        return KiteSettings.isDefaultBrowser();
    }

    @CalledByNative
    private static void chooseDefaultBrowser(WebContents contents) {
        KiteSettings.chooseDefaultBrowser(contents);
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
    private static void installUpdate(@JniType("std::string") String file) {
        KiteUpdater.install(file);
    }

    @CalledByNative
    private static boolean downloadUpdate(
            @JniType("std::string") String address, @JniType("std::string") String version) {
        return KiteUpdater.download(address, version);
    }

    @CalledByNative
    private static int updateProgress() {
        return KiteUpdater.downloadProgress();
    }

    @CalledByNative
    private static @JniType("std::string") String updateFile() {
        return KiteUpdater.downloadedFile();
    }

    @CalledByNative
    private static void forgetUpdate() {
        KiteUpdater.forgetDownload();
    }

    @CalledByNative
    private static boolean wasUpdated() {
        return KiteUpdater.wasUpdated();
    }

    @CalledByNative
    private static boolean showWhatsNew() {
        return KitePages.showWhatsNew();
    }

    @CalledByNative
    private static boolean remindOfUpdate(@JniType("std::string") String version) {
        return KitePages.remindOfUpdate(version);
    }

    @CalledByNative
    private static void lookNearby(boolean wanted) {
        KiteNearby.look(wanted);
    }

    @NativeMethods
    interface Natives {
        int blockedOnPage(WebContents contents);

        void blockElement(WebContents contents);

        void takeScreenshot(WebContents contents);

        void rememberPage(WebContents contents);

        boolean hasUpdate();

        boolean vpnIsOn();

        void onInstallEnded(boolean worked);

        @JniType("std::u16string")
        String containerName(WebContents contents);

        int containerColor(WebContents contents);

        @Nullable WebContents contentsForLink(
                WebContents source, @JniType("std::string") String link, boolean hidden);
    }
}
