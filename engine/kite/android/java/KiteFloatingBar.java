package org.chromium.chrome.browser.toolbar.top;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.view.View;

import androidx.annotation.ColorInt;

import org.chromium.base.ContextUtils;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.tab.Tab;
import org.chromium.ui.util.ColorUtils;

@NullMarked
class KiteFloatingBar {
    static final int PICTURE_DELAY_MS = 90;
    static final int COVER_FADE_MS = 160;
    static final int REDRAW_DELAY_MS = 70;
    static final int REDRAWS = 6;
    static final int HOME_CHECK_DELAY_MS = 400;
    static final int HOME_CHECKS = 4;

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
    private static final @ColorInt int DAY_PAGE_GLASS = 0xC7FFFFFF;
    private static final @ColorInt int NIGHT_PAGE_GLASS = 0xD91D2650;
    private static final @ColorInt int OLED_PAGE_GLASS = 0xDB10131F;
    private static final @ColorInt int DAY_SHEEN = 0xC4FFFFFF;
    private static final @ColorInt int NIGHT_SHEEN = 0x803A4A86;
    private static final @ColorInt int OLED_SHEEN = 0x40262C44;
    private static final @ColorInt int DAY_RIM = 0xFFFFFFFF;
    private static final @ColorInt int DAY_ADDRESS = 0xC7FFFFFF;
    private static final @ColorInt int NIGHT_ADDRESS = 0x24FFFFFF;
    private static final float FIELD_SIDE_DP = 14f;
    private static final float FIELD_EDGE_DP = 5f;
    private static final float FIELD_RING_DP = 1f;
    private static final @ColorInt int DAY_FIELD = 0xFFFFFFFF;
    private static final @ColorInt int NIGHT_FIELD = 0xFF141B3D;
    private static final @ColorInt int OLED_FIELD = 0xFF0C0F1B;
    private static final @ColorInt int DAY_RING = 0x1F0E1A33;
    private static final @ColorInt int NIGHT_RING = 0x2EFFFFFF;

    private final Paint mSurface = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mOutline = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mSheen = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF mShape = new RectF();
    private final float mDensity;
    private @ColorInt int mSheenColour;
    private int mSheenHeight;

    KiteFloatingBar(Context context) {
        mDensity = context.getResources().getDisplayMetrics().density;
        mOutline.setStyle(Paint.Style.STROKE);
        mOutline.setStrokeWidth(mDensity);
    }

    static @ColorInt int horizon(Context context) {
        int mode =
                context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        if (mode != Configuration.UI_MODE_NIGHT_YES) return DAY_HORIZON;
        return isOled() ? OLED_HORIZON : NIGHT_HORIZON;
    }

    private static boolean isOled() {
        return ContextUtils.getAppSharedPreferences().getBoolean(OLED, false);
    }

    static boolean isPage(@Nullable Tab tab) {
        return tab != null && !tab.isNativePage();
    }

    static @ColorInt int glassOverPage(@ColorInt int bar) {
        if (!isDark(bar)) return DAY_PAGE_GLASS;
        return isOled() ? OLED_PAGE_GLASS : NIGHT_PAGE_GLASS;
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
        shapeWholeBar(width, height);
        fill(canvas, glassOver(behind), visibility);
        outline(canvas, isDark(behind) ? DARK_OUTLINE : LIGHT_OUTLINE, visibility);
    }

    void drawLineAbove(Canvas canvas, int width, int height, @ColorInt int bar) {
        mSurface.setColor(bar);
        canvas.drawRect(0f, -height, width, 0f, mSurface);
    }

    void drawStrip(Canvas canvas, int width, int height, @ColorInt int bar, float visibility) {
        if (visibility <= 0f) return;
        mSurface.setColor(bar);
        mSurface.setAlpha(Math.round(255 * visibility));
        canvas.drawRect(0f, 0f, width, height, mSurface);
    }

    void drawCover(Canvas canvas, int width, int height, @ColorInt int bar, float visibility) {
        if (visibility <= 0f || width <= 0 || height <= 0) return;
        shapeWholeBar(width, height);
        fill(canvas, ColorUtils.overlayColor(bar, glassOverPage(bar)), visibility);
        drawShine(canvas, isDark(bar), visibility);
    }

    void drawOnGlass(Canvas canvas, int width, int height, @ColorInt int bar) {
        if (width <= 0 || height <= 0) return;
        shapeWholeBar(width, height);
        drawShine(canvas, isDark(bar), 1f);
    }

    void drawAddress(Canvas canvas, Rect bounds, @ColorInt int bar, float visibility) {
        if (visibility <= 0f || bounds.isEmpty()) return;
        mShape.set(bounds);
        fill(canvas, isDark(bar) ? NIGHT_ADDRESS : DAY_ADDRESS, visibility);
    }

    void drawField(Canvas canvas, int width, int height, @ColorInt int ground, float visibility) {
        if (visibility <= 0f || width <= 0 || height <= 0) return;
        boolean dark = isDark(ground);
        float side = FIELD_SIDE_DP * mDensity;
        float edge = FIELD_EDGE_DP * mDensity;
        mShape.set(side, edge, width - side, height - edge);
        fill(canvas, !dark ? DAY_FIELD : isOled() ? OLED_FIELD : NIGHT_FIELD, visibility);
        mOutline.setStrokeWidth(FIELD_RING_DP * mDensity);
        outline(canvas, dark ? NIGHT_RING : DAY_RING, visibility);
        mOutline.setStrokeWidth(mDensity);
    }

    private void shapeWholeBar(int width, int height) {
        float side = SIDE_DP * mDensity;
        float edge = EDGE_DP * mDensity;
        mShape.set(side, edge, width - side, height - edge);
    }

    private void drawShine(Canvas canvas, boolean dark, float visibility) {
        @ColorInt int colour = !dark ? DAY_SHEEN : isOled() ? OLED_SHEEN : NIGHT_SHEEN;
        int height = Math.round(mShape.bottom);
        if (colour != mSheenColour || height != mSheenHeight) {
            mSheenColour = colour;
            mSheenHeight = height;
            mSheen.setShader(
                    new LinearGradient(
                            0f,
                            mShape.top,
                            0f,
                            mShape.bottom,
                            colour,
                            colour & 0x00FFFFFF,
                            Shader.TileMode.CLAMP));
        }
        mSheen.setAlpha(Math.round(255 * visibility));
        float corner = mShape.height() / 2;
        canvas.drawRoundRect(mShape, corner, corner, mSheen);
        outline(canvas, dark ? DARK_OUTLINE : LIGHT_OUTLINE, visibility);
        if (!dark) outline(canvas, DAY_RIM, visibility);
    }

    private void outline(Canvas canvas, @ColorInt int colour, float visibility) {
        mOutline.setColor(colour);
        mOutline.setAlpha(Math.round((colour >>> 24) * visibility));
        float half = mDensity / 2;
        mShape.inset(half, half);
        float corner = mShape.height() / 2;
        canvas.drawRoundRect(mShape, corner, corner, mOutline);
        mShape.inset(half, half);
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
