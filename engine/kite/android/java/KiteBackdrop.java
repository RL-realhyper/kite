package org.chromium.chrome.browser.toolbar.top;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;
import android.view.View;

import androidx.annotation.ColorInt;

import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;

@NullMarked
public final class KiteBackdrop extends Drawable {
    private static final @ColorInt int[][] SKIES = {
        {0xFFBFDDFF, 0xFFEAF3FF},
        {0xFF070B1C, 0xFF1C1F47},
        {0xFF000000, 0xFF000000},
        {0xFF070B1C, 0xFF1C1F47},
    };
    private static final int DAY_ENDS_AT_DP = 240;

    private final View mView;
    private final int mLook;
    private final Paint mPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final int[] mPlace = new int[2];
    private int mStart = Integer.MIN_VALUE;
    private int mLength;

    public KiteBackdrop(View view, boolean isPrivate) {
        mView = view;
        mLook = KiteTabsLook.look(view.getContext(), isPrivate);
    }

    public static @ColorInt int top(Context context, boolean isPrivate) {
        return SKIES[KiteTabsLook.look(context, isPrivate)][0];
    }

    public static @ColorInt int bottom(Context context, boolean isPrivate) {
        return SKIES[KiteTabsLook.look(context, isPrivate)][1];
    }

    public Paint paint() {
        mView.getLocationInWindow(mPlace);
        int length = length();
        if (mPlace[1] != mStart || length != mLength) {
            mStart = mPlace[1];
            mLength = length;
            mPaint.setShader(
                    new LinearGradient(
                            0f,
                            -mStart,
                            0f,
                            mLength - mStart,
                            SKIES[mLook][0],
                            SKIES[mLook][1],
                            Shader.TileMode.CLAMP));
        }
        return mPaint;
    }

    private int length() {
        if (mLook == KiteTabsLook.DAY) {
            float density = mView.getResources().getDisplayMetrics().density;
            return Math.round(DAY_ENDS_AT_DP * density);
        }
        return Math.max(1, mView.getRootView().getHeight());
    }

    @Override
    public void draw(Canvas canvas) {
        canvas.drawRect(getBounds(), paint());
    }

    @Override
    public void setAlpha(int alpha) {}

    @Override
    public void setColorFilter(@Nullable ColorFilter filter) {}

    @Override
    public int getOpacity() {
        return PixelFormat.OPAQUE;
    }
}
