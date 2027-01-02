package org.chromium.chrome.browser.kite;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;

import org.chromium.base.ActivityState;
import org.chromium.base.ApplicationStatus;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.R;
import org.chromium.chrome.browser.IntentHandler;
import org.chromium.chrome.browser.app.ChromeActivity;
import org.chromium.chrome.browser.tab.Tab;
import org.chromium.chrome.browser.tab.TabLaunchType;
import org.chromium.chrome.browser.tabmodel.TabCreator;
import org.chromium.chrome.browser.ui.messages.snackbar.Snackbar;
import org.chromium.chrome.browser.ui.messages.snackbar.SnackbarManager.SnackbarController;
import org.chromium.content_public.browser.WebContents;
import org.chromium.ui.base.WindowAndroid;

import java.util.Locale;

@NullMarked
public class KitePages {
    private static final String ADDRESS = "chrome://kite/";
    private static final String UPDATE_PAGE = "settings#about";
    private static final int REMINDER_MS = 10000;
    private static final String[] BROWSER_PAGES = {
        "chrome:", "chrome-native:", "kite:", "view-source:"
    };

    private KitePages() {}

    public static boolean open(int menuItem, @Nullable Tab tab, TabCreator tabs) {
        WebContents contents = tab == null ? null : tab.getWebContents();
        if (menuItem == R.id.kite_block_element_id) {
            KiteBridge.blockElement(contents);
            return true;
        }
        if (menuItem == R.id.kite_screenshot_id) {
            KiteBridge.takeScreenshot(contents);
            return true;
        }
        String page = pageFor(menuItem);
        if (page == null) return false;
        if (menuItem == R.id.kite_containers_id) KiteBridge.rememberPage(contents);
        show(page, tabs);
        return true;
    }

    public static void openSettings(TabCreator tabs) {
        show("settings", tabs);
    }

    static boolean showWhatsNew() {
        return browserInUse() != null && KitePageActivity.open(ADDRESS + "whats-new");
    }

    static boolean remindOfUpdate(String version) {
        ChromeActivity browser = browserInUse();
        if (browser == null) return false;
        SnackbarController openUpdate =
                new SnackbarController() {
                    @Override
                    public void onAction(@Nullable Object data) {
                        KitePageActivity.open(ADDRESS + UPDATE_PAGE);
                    }
                };
        browser.getSnackbarManager()
                .showSnackbar(
                        Snackbar.make(
                                        browser.getString(R.string.kite_update_reminder, version),
                                        openUpdate,
                                        Snackbar.TYPE_ACTION,
                                        Snackbar.UMA_UNKNOWN)
                                .setAction(browser.getString(R.string.kite_update), null)
                                .setDuration(REMINDER_MS));
        return true;
    }

    private static @Nullable ChromeActivity browserInUse() {
        Activity activity = ApplicationStatus.getLastTrackedFocusedActivity();
        return activity instanceof ChromeActivity browser
                        && ApplicationStatus.getStateForActivity(activity) == ActivityState.RESUMED
                        && activity.hasWindowFocus()
                ? browser
                : null;
    }

    private static void show(String page, TabCreator tabs) {
        if (KitePageActivity.open(ADDRESS + page)) return;
        tabs.launchUrl(ADDRESS + page, TabLaunchType.FROM_CHROME_UI);
    }

    public static boolean leaveContainer(Tab tab, String address) {
        if (!isBrowserPage(address)) return false;
        if (KiteBridge.containerName(tab.getWebContents()).isEmpty()) return false;
        WindowAndroid window = tab.getWindowAndroid();
        Activity activity = window == null ? null : window.getActivity().get();
        if (!(activity instanceof ChromeActivity)) return false;
        ((ChromeActivity) activity)
                .getTabCreator(false)
                .launchUrl(address, TabLaunchType.FROM_CHROME_UI);
        return true;
    }

    public static void openSavedPasswords() {
        if (KitePageActivity.open(ADDRESS + "passwords")) return;
        Intent page = new Intent(Intent.ACTION_VIEW, Uri.parse(ADDRESS + "passwords"));
        IntentHandler.startChromeLauncherActivityForTrustedIntent(page);
    }

    private static boolean isBrowserPage(String address) {
        String lower = address.toLowerCase(Locale.ROOT);
        for (String start : BROWSER_PAGES) {
            if (lower.startsWith(start)) return true;
        }
        return false;
    }

    private static @Nullable String pageFor(int menuItem) {
        if (menuItem == R.id.kite_workspaces_id) return "workspaces";
        if (menuItem == R.id.kite_containers_id) return "containers";
        if (menuItem == R.id.kite_sync_id) return "sync";
        if (menuItem == R.id.kite_vpn_id) return "vpn";
        if (menuItem == R.id.kite_update_id) return UPDATE_PAGE;
        return menuItem == R.id.kite_yours_id ? "settings#appearance" : null;
    }
}
