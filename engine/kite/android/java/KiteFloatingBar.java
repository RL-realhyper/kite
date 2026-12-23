package org.chromium.chrome.browser.toolbar.top;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;

import androidx.annotation.ColorInt;

import org.chromium.base.ContextUtils;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.ui.util.ColorUtils;

@NullMarked
class KiteFloatingBar {
    private static final float SIDE_DP = 10f;
    private static final float EDGE_DP = 3f;
    private static final float GAP_DP = 4f;
    private static final String OLED = "kite_oled";
    private static final @ColorInt int DAY_HORIZON = 0xFFFFE3EC;
    private static final @ColorInt int NIGHT_HORIZON = 0xFF6B4A7E;
    private static final @ColorInt int OLED_HORIZON = 0xFF0B0F20;
    private static final @ColorInt int NIGHT_GLASS = 0x8F141B3D;
    private static final @ColorInt int LIGHT_SURFACE = 0x99FFFFFF;
    private static final @ColorInt int DARK_SURFACE = 0x1AFFFFFF;
    private static final @ColorInt int LIGHT_OUTLINE = 0x1A0E1A33;
    private static final @ColorInt int DARK_OUTLINE = 0x24FFFFFF;

    private final Paint mSurface = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mOutline = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF mShape = new RectF();
    private final float mDensity;

    KiteFloatingBar(Context context) {
        mDensity = context.getResources().getDisplayMetrics().density;
        mOutline.setStyle(Paint.Style.STROKE);
        mOutline.setStrokeWidth(mDensity);
    }

    static @ColorInt int horizon(Context context) {
        int mode =
                context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        if (mode != Configuration.UI_MODE_NIGHT_YES) return DAY_HORIZON;
        return ContextUtils.getAppSharedPreferences().getBoolean(OLED, false)
                ? OLED_HORIZON
                : NIGHT_HORIZON;
    }

    static @ColorInt int addressOnSky(Context context) {
        @ColorInt int glass = glassOver(horizon(context));
        return ColorUtils.overlayColor(glass, isDark(glass) ? DARK_SURFACE : LIGHT_SURFACE);
    }

    private static @ColorInt int glassOver(@ColorInt int behind) {
        if (behind == NIGHT_HORIZON) return ColorUtils.overlayColor(behind, NIGHT_GLASS);
        return ColorUtils.overlayColor(behind, isDark(behind) ? DARK_SURFACE : LIGHT_SURFACE);
    }

    private static boolean isDark(@ColorInt int colour) {
        return ColorUtils.shouldUseLightForegroundOnBackground(colour);
    }

    void drawAroundEverything(
            Canvas canvas, int width, int height, @ColorInt int behind, float visibility) {
        if (visibility <= 0f || width <= 0 || height <= 0) return;
        boolean dark = isDark(behind);
        float side = SIDE_DP * mDensity;
        float edge = EDGE_DP * mDensity;
        mShape.set(side, edge, width - side, height - edge);
        fill(canvas, glassOver(behind), visibility);

        int outline = dark ? DARK_OUTLINE : LIGHT_OUTLINE;
        mOutline.setColor(outline);
        mOutline.setAlpha(Math.round((outline >>> 24) * visibility));
        float half = mDensity / 2;
        mShape.inset(half, half);
        float corner = mShape.height() / 2;
        canvas.drawRoundRect(mShape, corner, corner, mOutline);
    }

    void drawAroundButtons(
            Canvas canvas,
            @Nullable View buttons,
            int width,
            float top,
            float bottom,
            @ColorInt int colour,
            float visibility) {
        if (visibility <= 0f || bottom <= top || buttons == null) return;
        if (buttons.getVisibility() != View.VISIBLE || buttons.getWidth() <= 0) return;
        float side = SIDE_DP * mDensity;
        float gap = GAP_DP * mDensity;
        float left = buttons.getX();
        float right = left + buttons.getWidth();
        boolean atLeft = left + right < width;
        mShape.set(
                atLeft ? Math.max(left, side) : left + gap,
                top,
                atLeft ? right - gap : Math.min(right, width - side),
                bottom);
        if (mShape.width() < mShape.height()) return;
        fill(canvas, colour, visibility);
    }

    private void fill(Canvas canvas, @ColorInt int colour, float visibility) {
        mSurface.setColor(colour);
        mSurface.setAlpha(Math.round((colour >>> 24) * visibility));
        float corner = mShape.height() / 2;
        canvas.drawRoundRect(mShape, corner, corner, mSurface);
    }
}
