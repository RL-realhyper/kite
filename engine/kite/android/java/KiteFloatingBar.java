package org.chromium.chrome.browser.toolbar.top;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;

import androidx.annotation.ColorInt;

import org.chromium.build.annotations.NullMarked;
import org.chromium.ui.util.ColorUtils;

@NullMarked
class KiteFloatingBar {
    private static final float SIDE_DP = 8f;
    private static final float EDGE_DP = 3f;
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

    void draw(Canvas canvas, int width, int height, @ColorInt int behind, float visibility) {
        if (visibility <= 0f || width <= 0 || height <= 0) return;
        boolean dark = ColorUtils.shouldUseLightForegroundOnBackground(behind);
        float side = SIDE_DP * mDensity;
        float edge = EDGE_DP * mDensity;
        mShape.set(side, edge, width - side, height - edge);
        mSurface.setColor(ColorUtils.overlayColor(behind, dark ? DARK_SURFACE : LIGHT_SURFACE));
        mSurface.setAlpha(Math.round(255 * visibility));
        float corner = mShape.height() / 2;
        canvas.drawRoundRect(mShape, corner, corner, mSurface);

        int outline = dark ? DARK_OUTLINE : LIGHT_OUTLINE;
        mOutline.setColor(outline);
        mOutline.setAlpha(Math.round((outline >>> 24) * visibility));
        float half = mDensity / 2;
        mShape.inset(half, half);
        canvas.drawRoundRect(mShape, corner - half, corner - half, mOutline);
    }
}
