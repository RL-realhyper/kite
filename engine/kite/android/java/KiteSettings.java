package org.chromium.chrome.browser.kite;

import android.app.Activity;
import android.app.role.RoleManager;
import android.content.Intent;
import android.provider.Settings;

import org.chromium.base.ContextUtils;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.night_mode.KiteLook;
import org.chromium.chrome.browser.night_mode.NightModeUtils;
import org.chromium.chrome.browser.night_mode.ThemeType;
import org.chromium.chrome.browser.settings.SettingsNavigationFactory;
import org.chromium.chrome.browser.toolbar.ToolbarPositionController.ToolbarPositionAndSource;
import org.chromium.chrome.browser.toolbar.settings.AddressBarPreference;
import org.chromium.components.browser_ui.settings.SettingsNavigation.SettingsFragment;
import org.chromium.content_public.browser.WebContents;
import org.chromium.ui.base.DeviceFormFactor;
import org.chromium.ui.base.WindowAndroid;

@NullMarked
class KiteSettings {
    private KiteSettings() {}

    static void open(WebContents contents, String screen) {
        Activity activity = activityOf(contents);
        if (activity == null) return;
        if (screen.equals("leave")) {
            if (activity instanceof KitePageActivity) activity.finish();
            return;
        }
        if (screen.startsWith("tab:")) {
            if (activity instanceof KitePageActivity page) page.openInTab(screen.substring(4));
            return;
        }
        SettingsNavigationFactory.createSettingsNavigation(activity)
                .startSettings(activity, named(screen));
    }

    static String look() {
        return String.join(" ", theme(), KiteLook.wantsDailyPhoto() ? "on" : "off", bar());
    }

    static void setLook(String name, String value) {
        if (name.equals("theme")) {
            setTheme(value);
        } else if (name.equals("photo")) {
            KiteLook.setDailyPhoto(Boolean.parseBoolean(value));
        } else if (name.equals("bar")) {
            AddressBarPreference.setToolbarPositionAndSource(
                    value.equals("top")
                            ? ToolbarPositionAndSource.TOP_SETTINGS
                            : ToolbarPositionAndSource.BOTTOM_SETTINGS);
        }
    }

    private static String theme() {
        int chosen = NightModeUtils.getThemeSetting();
        if (chosen == ThemeType.LIGHT) return "day";
        if (chosen != ThemeType.DARK) return "auto";
        return KiteLook.isOled() ? "black" : "night";
    }

    private static void setTheme(String theme) {
        if (theme.equals("day")) {
            NightModeUtils.setThemeSetting(ThemeType.LIGHT);
        } else if (theme.equals("auto")) {
            NightModeUtils.setThemeSetting(ThemeType.SYSTEM_DEFAULT);
        } else {
            KiteLook.setOled(theme.equals("black"));
            NightModeUtils.setThemeSetting(ThemeType.DARK);
        }
    }

    private static String bar() {
        if (DeviceFormFactor.isTablet()) return "none";
        return AddressBarPreference.isToolbarConfiguredToShowOnTop() ? "top" : "bottom";
    }

    static boolean isDefaultBrowser() {
        RoleManager roles =
                ContextUtils.getApplicationContext().getSystemService(RoleManager.class);
        return roles != null && roles.isRoleHeld(RoleManager.ROLE_BROWSER);
    }

    static void chooseDefaultBrowser(WebContents contents) {
        Activity activity = activityOf(contents);
        if (activity == null) return;
        activity.startActivity(new Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS));
    }

    private static @Nullable Activity activityOf(WebContents contents) {
        WindowAndroid window = contents.getTopLevelNativeWindow();
        return window == null ? null : window.getActivity().get();
    }

    private static @SettingsFragment int named(String screen) {
        switch (screen) {
            case "theme":
                return SettingsFragment.THEME;
            case "homepage":
                return SettingsFragment.HOMEPAGE;
            case "address-bar":
                return SettingsFragment.ADDRESS_BAR;
            case "toolbar-shortcut":
                return SettingsFragment.ADAPTIVE_TOOLBAR;
            case "tabs":
                return SettingsFragment.TABS;
            case "clear-data":
                return SettingsFragment.CLEAR_BROWSING_DATA;
            case "sites":
                return SettingsFragment.SITE;
            case "privacy":
                return SettingsFragment.PRIVACY;
            case "languages":
                return SettingsFragment.LANGUAGE;
            case "downloads":
                return SettingsFragment.DOWNLOADS;
            case "accessibility":
                return SettingsFragment.ACCESSIBILITY;
            default:
                return SettingsFragment.MAIN;
        }
    }
}
