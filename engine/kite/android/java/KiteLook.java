package org.chromium.chrome.browser.night_mode;

import android.app.Activity;

import org.chromium.base.ApplicationStatus;
import org.chromium.base.ContextUtils;
import org.chromium.build.annotations.NullMarked;
import org.chromium.components.browser_ui.settings.ChromeSwitchPreference;
import org.chromium.ui.util.ColorUtils;

@NullMarked
public class KiteLook {
    public static final String OLED = "kite_oled";
    public static final String DAILY_PHOTO = "kite_daily_photo";

    private KiteLook() {}

    public static boolean isOled() {
        return isOn(OLED);
    }

    public static boolean wantsDailyPhoto() {
        return isOn(DAILY_PHOTO);
    }

    public static void stopDailyPhoto() {
        setDailyPhoto(false);
    }

    public static void setDailyPhoto(boolean on) {
        set(DAILY_PHOTO, on);
    }

    public static void setOled(boolean on) {
        if (on == isOled()) return;
        set(OLED, on);
        for (Activity activity : ApplicationStatus.getRunningActivities()) {
            if (ColorUtils.inNightMode(activity)) activity.recreate();
        }
    }

    public static void connectOled(ChromeSwitchPreference choice) {
        choice.setChecked(isOled());
        choice.setOnPreferenceChangeListener(
                (preference, wanted) -> {
                    setOled((boolean) wanted);
                    return true;
                });
    }

    public static void connectDailyPhoto(ChromeSwitchPreference choice) {
        choice.setChecked(wantsDailyPhoto());
        choice.setOnPreferenceChangeListener(
                (preference, wanted) -> {
                    setDailyPhoto((boolean) wanted);
                    return true;
                });
    }

    private static boolean isOn(String name) {
        return ContextUtils.getAppSharedPreferences().getBoolean(name, false);
    }

    private static void set(String name, boolean on) {
        ContextUtils.getAppSharedPreferences().edit().putBoolean(name, on).apply();
    }
}
