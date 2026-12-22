package org.chromium.chrome.browser.ntp;

import android.content.Context;
import android.graphics.Bitmap;

import org.chromium.base.ContextUtils;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.night_mode.KiteLook;
import org.chromium.chrome.browser.ntp_customization.NtpCustomizationConfigManager;
import org.chromium.chrome.browser.ntp_customization.NtpCustomizationUtils;
import org.chromium.chrome.browser.ntp_customization.NtpCustomizationUtils.NtpBackgroundType;
import org.chromium.chrome.browser.ntp_customization.theme_sync.data.NtpBackgroundDataUploadImage;
import org.chromium.chrome.browser.ntp_customization.theme_sync.data.PlatformType;
import org.chromium.chrome.browser.profiles.ProfileManager;
import org.chromium.components.image_fetcher.ImageFetcher;
import org.chromium.url.GURL;

import java.time.LocalDate;

@NullMarked
class KiteDailyPhoto {
    private static final String[][] PHOTOS = {};
    private static final String ADDRESS = "https://images.unsplash.com/";
    private static final String PHONE_SIZE = "?w=1440&h=2560&fit=crop&crop=entropy&q=75&fm=jpg";
    private static final String TABLET_SIZE = "?w=2560&h=1600&fit=crop&crop=entropy&q=75&fm=jpg";
    private static final String SHOWN_DAY = "kite_daily_photo_day";
    private static final String SHOWN_COLOUR = "kite_daily_photo_colour";
    private static final long NEVER = -1;
    private static final int TABLET_WIDTH_DP = 600;

    private static boolean sLoading;

    private KiteDailyPhoto() {}

    static boolean isPictureShown() {
        int type = NtpCustomizationConfigManager.getInstance().getBackgroundType();
        return type == NtpBackgroundType.IMAGE_FROM_DISK
                || type == NtpBackgroundType.THEME_COLLECTION;
    }

    private static boolean isDailyPhotoShown() {
        String colour =
                ContextUtils.getAppSharedPreferences().getString(SHOWN_COLOUR, null);
        return isPictureShown() && currentColour().equals(colour);
    }

    private static String currentColour() {
        return String.valueOf(
                NtpCustomizationUtils.getCustomizedPrimaryColorFromSharedPreference());
    }

    static @Nullable String photographer() {
        long day = shownDay();
        if (day == NEVER || !KiteLook.wantsDailyPhoto() || !isDailyPhotoShown()) return null;
        return photoOf(day)[1];
    }

    static void refresh(Context context) {
        if (!ProfileManager.isInitialized()) return;
        long shown = shownDay();
        if (!KiteLook.wantsDailyPhoto()) {
            if (shown != NEVER) remove(context);
            return;
        }
        if (shown != NEVER && !isDailyPhotoShown()) {
            KiteLook.stopDailyPhoto();
            forget();
            return;
        }
        long today = LocalDate.now().toEpochDay();
        if (shown != today && !sLoading) load(context, today);
    }

    private static void load(Context context, long day) {
        sLoading = true;
        boolean tablet =
                context.getResources().getConfiguration().smallestScreenWidthDp >= TABLET_WIDTH_DP;
        GURL address = new GURL(ADDRESS + photoOf(day)[0] + (tablet ? TABLET_SIZE : PHONE_SIZE));
        ImageFetcher fetcher =
                NtpCustomizationUtils.createImageFetcher(ProfileManager.getLastUsedRegularProfile());
        NtpCustomizationUtils.fetchThemeCollectionImage(
                fetcher,
                address,
                photo -> {
                    sLoading = false;
                    if (photo != null && KiteLook.wantsDailyPhoto()) show(context, photo, day);
                    fetcher.destroy();
                });
    }

    private static void show(Context context, Bitmap photo, long day) {
        NtpCustomizationConfigManager.getInstance()
                .onBackgroundDataChanged(
                        context,
                        new NtpBackgroundDataUploadImage(
                                PlatformType.ANDROID,
                                NtpCustomizationUtils.getDefaultBackgroundImageInfo(context, photo),
                                photo,
                                null,
                                null));
        ContextUtils.getAppSharedPreferences()
                .edit()
                .putLong(SHOWN_DAY, day)
                .putString(SHOWN_COLOUR, currentColour())
                .apply();
    }

    private static void remove(Context context) {
        boolean shown = isDailyPhotoShown();
        forget();
        if (shown) {
            NtpCustomizationConfigManager.getInstance().onBackgroundDataChanged(context, null);
        }
    }

    private static String[] photoOf(long day) {
        return PHOTOS[(int) (day % PHOTOS.length)];
    }

    private static long shownDay() {
        return ContextUtils.getAppSharedPreferences().getLong(SHOWN_DAY, NEVER);
    }

    private static void forget() {
        ContextUtils.getAppSharedPreferences()
                .edit()
                .remove(SHOWN_DAY)
                .remove(SHOWN_COLOUR)
                .apply();
    }
}
