package org.chromium.chrome.browser.toolbar.top;

import static org.chromium.build.NullUtil.assumeNonNull;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.view.View;
import android.widget.TextView;

import androidx.annotation.ColorInt;

import org.chromium.base.ContextUtils;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.toolbar.R;

@NullMarked
public final class KiteTabsLook {
    private static final String OLED_SETTING = "kite_oled";
    static final int DAY = 0;
    private static final int NIGHT = 1;
    private static final int OLED = 2;
    private static final int PRIVATE = 3;

    private static final @ColorInt int[] SKY = {0xFFE3EDFF, 0xFF2A275A, 0xFF000000, 0xFF1F1B4A};
    private static final @ColorInt int[] CARD = {0xFFFBFDFF, 0xFF141B3D, 0xFF0C0F1B, 0xFF141B3D};
    private static final @ColorInt int[] EDGE = {0xCCFFFFFF, 0x2EF5F7FF, 0x33A9C8FF, 0x2EF5F7FF};
    private static final @ColorInt int[] LINE = {0x1A0E1A33, 0x24F5F7FF, 0x2EA9C8FF, 0x24F5F7FF};
    private static final @ColorInt int[] RING = {0xFF2F6BFF, 0xFF6FB1FF, 0xFF6FB1FF, 0xFF6FB1FF};
    private static final @ColorInt int[] TEXT = {0xFF0E1A33, 0xFFF5F7FF, 0xFFE4E7F2, 0xFFF5F7FF};
    private static final @ColorInt int[] SWITCH = {0xFFF2F7FF, 0xFF1C2048, 0xFF070910, 0xFF181A42};
    private static final @ColorInt int[] ACTION = {0xFF2257E6, 0xFF6FB1FF, 0xFF6FB1FF, 0xFF6FB1FF};
    private static final @ColorInt int[] ON_ACTION = {
        0xFFFBFDFF, 0xFF070B1C, 0xFF000000, 0xFF070B1C
    };
    private static final @ColorInt int[] GLASS_TOP = {
        0xD9FFFFFF, 0xA62B3158, 0xFF0C0F1B, 0xA62B3158
    };
    private static final @ColorInt int[] GLASS_BOTTOM = {
        0x8FFBFDFF, 0x8F141B3D, 0xFF070910, 0x8F141B3D
    };

    private static final float CARD_INSET_DP = 8f;
    private static final float CARD_CORNER_DP = 24f;
    private static final float RING_DP = 3f;
    private static final float ROW_CORNER_DP = 14f;
    private static final int QUIET_ALPHA = 0xB8;

    private KiteTabsLook() {}

    static int look(Context context, boolean isPrivate) {
        int mode =
                context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        boolean night = mode == Configuration.UI_MODE_NIGHT_YES;
        if (night && ContextUtils.getAppSharedPreferences().getBoolean(OLED_SETTING, false)) {
            return OLED;
        }
        if (isPrivate) return PRIVATE;
        return night ? NIGHT : DAY;
    }

    public static @ColorInt int sky(Context context, boolean isPrivate) {
        return SKY[look(context, isPrivate)];
    }

    public static @ColorInt int card(Context context, boolean isPrivate) {
        return CARD[look(context, isPrivate)];
    }

    public static @ColorInt int paneSwitch(Context context, boolean isPrivate) {
        return SWITCH[look(context, isPrivate)];
    }

    public static @ColorInt int text(Context context, boolean isPrivate) {
        return TEXT[look(context, isPrivate)];
    }

    public static @ColorInt int action(Context context, boolean isPrivate) {
        return ACTION[look(context, isPrivate)];
    }

    public static @ColorInt int onAction(Context context, boolean isPrivate) {
        return ON_ACTION[look(context, isPrivate)];
    }

    public static Drawable icon(Context context, boolean isPrivate, @ColorInt int colour) {
        int picture = isPrivate ? R.drawable.kite_side_private : R.drawable.kite_side_tabs;
        Drawable icon = assumeNonNull(context.getDrawable(picture)).mutate();
        icon.setTint(colour);
        return icon;
    }

    public static Drawable pill(
            Context context, boolean isPrivate, @ColorInt int colour, float cornerDp) {
        float density = context.getResources().getDisplayMetrics().density;
        GradientDrawable pill = new GradientDrawable();
        pill.setColor(colour);
        pill.setCornerRadius(cornerDp * density);
        pill.setStroke(Math.max(1, Math.round(density)), EDGE[look(context, isPrivate)]);
        return pill;
    }

    public static void dressRow(View row, boolean isPrivate, boolean isOpen) {
        Context context = row.getContext();
        row.setBackground(
                isOpen
                        ? pill(context, isPrivate, card(context, isPrivate), ROW_CORNER_DP)
                        : new GradientDrawable());
    }

    public static void writeRow(TextView title, boolean isPrivate, boolean isOpen) {
        int text = text(title.getContext(), isPrivate);
        title.setTextColor(isOpen ? text : quiet(text));
        title.setTypeface(Typeface.create(title.getTypeface(), isOpen ? 600 : 400, false));
    }

    public static @ColorInt int line(Context context, boolean isPrivate) {
        return LINE[look(context, isPrivate)];
    }

    public static @ColorInt int quiet(@ColorInt int text) {
        return (text & 0x00FFFFFF) | (QUIET_ALPHA << 24);
    }

    public static Drawable glass(Context context, boolean isPrivate, float cornerDp) {
        int look = look(context, isPrivate);
        float density = context.getResources().getDisplayMetrics().density;
        GradientDrawable glass =
                new GradientDrawable(
                        GradientDrawable.Orientation.TOP_BOTTOM,
                        new int[] {GLASS_TOP[look], GLASS_BOTTOM[look]});
        glass.setCornerRadius(cornerDp * density);
        glass.setStroke(Math.max(1, Math.round(density)), EDGE[look]);
        return glass;
    }

    public static Drawable cardOutline(
            Context context, boolean isPrivate, boolean isOpen, @Nullable Drawable focusRing) {
        int look = look(context, isPrivate);
        float density = context.getResources().getDisplayMetrics().density;
        float ring = isOpen ? RING_DP : 0f;
        int inset = Math.round((CARD_INSET_DP - ring) * density);
        GradientDrawable outline = new GradientDrawable();
        outline.setCornerRadius((CARD_CORNER_DP + ring) * density);
        outline.setStroke(
                Math.max(1, Math.round((isOpen ? RING_DP : 1f) * density)),
                isOpen ? RING[look] : EDGE[look]);
        Drawable[] layers =
                focusRing == null ? new Drawable[] {outline} : new Drawable[] {outline, focusRing};
        LayerDrawable everything = new LayerDrawable(layers);
        everything.setLayerInset(0, inset, inset, inset, inset);
        return everything;
    }
}
