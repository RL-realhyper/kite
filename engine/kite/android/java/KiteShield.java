package org.chromium.chrome.browser.kite;

import android.app.Activity;
import android.content.Context;
import android.view.View;

import androidx.appcompat.content.res.AppCompatResources;

import org.chromium.base.ContextUtils;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.R;
import org.chromium.chrome.browser.app.ChromeActivity;
import org.chromium.chrome.browser.omnibox.KiteShieldBadge;
import org.chromium.chrome.browser.profiles.Profile;
import org.chromium.chrome.browser.tab.Tab;
import org.chromium.chrome.browser.ui.appmenu.AppMenuHandler.AppMenuItemType;
import org.chromium.chrome.browser.ui.appmenu.AppMenuItemProperties;
import org.chromium.components.browser_ui.site_settings.WebsitePreferenceBridge;
import org.chromium.components.content_settings.ContentSetting;
import org.chromium.components.content_settings.ContentSettingsType;
import org.chromium.components.user_prefs.UserPrefs;
import org.chromium.ui.modelutil.MVCListAdapter.ListItem;
import org.chromium.ui.modelutil.MVCListAdapter.ModelList;
import org.chromium.ui.modelutil.PropertyModel;
import org.chromium.url.GURL;

import java.text.NumberFormat;
import java.util.concurrent.TimeUnit;

@NullMarked
public class KiteShield {
    private static final String BLOCKED_DAYS = "kite.blocked_days_text";
    private static final int DAYS_KEPT = 7;

    private static final KiteShieldBadge.Source sBadgeSource =
            new KiteShieldBadge.Source() {
                @Override
                public int blockedOn(Tab tab) {
                    return KiteBridge.blockedOnPage(tab.getWebContents());
                }

                @Override
                public String containerOf(Tab tab) {
                    return KiteBridge.containerName(tab.getWebContents());
                }

                @Override
                public int containerColor(Tab tab) {
                    return KiteBridge.containerColor(tab.getWebContents());
                }

                @Override
                public String describe(String container, int blocked) {
                    Context context = ContextUtils.getApplicationContext();
                    String count = blockedHere(context, blocked);
                    return container.isEmpty()
                            ? count
                            : context.getString(R.string.kite_in_container, container, count);
                }

                @Override
                public void openMenu(View badge) {
                    Activity activity = ContextUtils.activityFromContext(badge.getContext());
                    if (activity instanceof ChromeActivity) {
                        ((ChromeActivity) activity)
                                .getMenuOrKeyboardActionController()
                                .onMenuOrKeyboardAction(R.id.show_menu, false);
                    }
                }
            };

    private KiteShield() {}

    static void onBlockedChanged() {
        KiteShieldBadge.setSource(sBadgeSource);
    }

    private static String blockedHere(Context context, int blocked) {
        return context.getResources()
                .getQuantityString(
                        R.plurals.kite_blocked_here,
                        blocked,
                        NumberFormat.getIntegerInstance().format(blocked));
    }

    private static String status(Context context, Tab tab, boolean on) {
        if (!on) return context.getString(R.string.kite_shield_off);
        int blocked = KiteBridge.blockedOnPage(tab.getWebContents());
        return blocked > 0
                ? blockedHere(context, blocked)
                : context.getString(R.string.kite_shield_on);
    }

    public static boolean protects(@Nullable Tab tab) {
        if (tab == null || tab.isNativePage()) return false;
        String scheme = tab.getUrl().getScheme();
        return scheme.equals("https") || scheme.equals("http");
    }

    public static ListItem menuItem(Context context, Tab tab) {
        boolean on = isOn(tab);
        PropertyModel toggle =
                new PropertyModel.Builder(AppMenuItemProperties.ALL_ICON_KEYS)
                        .with(AppMenuItemProperties.MENU_ITEM_ID, R.id.kite_shield_id)
                        .with(AppMenuItemProperties.CHECKABLE, true)
                        .with(AppMenuItemProperties.CHECKED, on)
                        .with(AppMenuItemProperties.ENABLED, true)
                        .build();
        ModelList toggles = new ModelList();
        toggles.add(new ListItem(0, toggle));
        PropertyModel model =
                new PropertyModel.Builder(AppMenuItemProperties.ALL_KEYS)
                        .with(AppMenuItemProperties.MENU_ITEM_ID, R.id.kite_shield_id)
                        .with(AppMenuItemProperties.TITLE, context.getString(R.string.kite_shield))
                        .with(AppMenuItemProperties.TITLE_CONDENSED, status(context, tab, on))
                        .with(
                                AppMenuItemProperties.ICON,
                                AppCompatResources.getDrawable(context, R.drawable.kite_shield))
                        .with(AppMenuItemProperties.ENABLED, true)
                        .with(AppMenuItemProperties.MENU_ICON_AT_START, true)
                        .with(AppMenuItemProperties.ADDITIONAL_ICONS, toggles)
                        .build();
        return new ListItem(AppMenuItemType.TITLE_BUTTON, model);
    }

    public static void toggle(Tab tab) {
        GURL site = tab.getUrl();
        WebsitePreferenceBridge.setContentSettingDefaultScope(
                tab.getProfile(),
                ContentSettingsType.ADS,
                site,
                site,
                isOn(tab) ? ContentSetting.ALLOW : ContentSetting.DEFAULT);
        tab.reload();
    }

    private static boolean isOn(Tab tab) {
        GURL site = tab.getUrl();
        return WebsitePreferenceBridge.getContentSetting(
                        tab.getProfile(), ContentSettingsType.ADS, site, site)
                != ContentSetting.ALLOW;
    }

    public static long blockedThisWeek(Profile profile) {
        if (!UserPrefs.areNativePrefsLoaded(profile)) return 0;
        long today = TimeUnit.MILLISECONDS.toDays(System.currentTimeMillis());
        long sum = 0;
        for (String entry : UserPrefs.get(profile).getString(BLOCKED_DAYS).split(",")) {
            String[] parts = entry.split(":");
            if (parts.length != 2) continue;
            long age = today - Long.parseLong(parts[0]);
            if (age >= 0 && age < DAYS_KEPT) sum += Long.parseLong(parts[1]);
        }
        return sum;
    }
}
