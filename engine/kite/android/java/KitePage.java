package org.chromium.ui.util;

import static org.chromium.build.NullUtil.assumeNonNull;

import android.content.Context;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.util.TypedValue;
import android.view.View;
import android.widget.TextView;

import androidx.annotation.ColorInt;
import androidx.annotation.DrawableRes;
import androidx.annotation.FontRes;
import androidx.annotation.StyleRes;

import org.chromium.base.ContextUtils;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.ui.R;

@NullMarked
public final class KitePage {
    public static final int SIDE_DP = 16;
    public static final int CORNER_DP = 22;
    public static final int ROW_DP = 54;
    public static final int ICON_DP = 20;
    public static final int TILE_CORNER_DP = 13;
    public static final int OPEN = 0;
    public static final int KEEP = 1;
    public static final int REMOVE = 2;
    public static final int DELETE = 3;
    public static final int PAUSE = 4;
    public static final int RESUME = 5;

    private static final String OLED_SETTING = "kite_oled";
    private static final int DAY = 0;
    private static final int NIGHT = 1;
    private static final int OLED = 2;

    private static final @ColorInt int[] SKY = {0xFFEAF3FF, 0xFF3A3470, 0xFF04060F};
    private static final @ColorInt int[] GROUND = {0xFFFBFDFF, 0xFF070B1C, 0xFF000000};
    private static final @ColorInt int[] CARD = {0xFFFBFDFF, 0xFF141B3D, 0xFF0C0F1B};
    private static final @ColorInt int[] LINE = {0x1F0E1A33, 0x1FF5F7FF, 0x1FA9C8FF};
    private static final @ColorInt int[] TEXT = {0xFF0E1A33, 0xFFF5F7FF, 0xFFE4E7F2};
    private static final @ColorInt int[] QUIET = {0xB30E1A33, 0xB3F5F7FF, 0xFF9AA1B8};
    private static final @ColorInt int[] ACCENT = {0xFF2F6BFF, 0xFF6FB1FF, 0xFF6FB1FF};
    private static final @ColorInt int[] LINK = {0xFF2257E6, 0xFF6FB1FF, 0xFF6FB1FF};
    private static final int SKY_DP = 260;
    private static final int TITLE_SP = 34;
    private static final int LABEL_SP = 14;
    private static final int LABEL_WEIGHT = 600;
    private static final int PRESS_ALPHA = 0x1A;

    private KitePage() {}

    public static @ColorInt int skyTop(Context context) {
        return SKY[look(context)];
    }

    public static @ColorInt int ground(Context context) {
        return GROUND[look(context)];
    }

    public static @ColorInt int card(Context context) {
        return CARD[look(context)];
    }

    public static @ColorInt int line(Context context) {
        return LINE[look(context)];
    }

    public static @ColorInt int text(Context context) {
        return TEXT[look(context)];
    }

    public static @ColorInt int quietText(Context context) {
        return QUIET[look(context)];
    }

    public static @ColorInt int accent(Context context) {
        return ACCENT[look(context)];
    }

    public static @ColorInt int link(Context context) {
        return LINK[look(context)];
    }

    public static Drawable sky(Context context) {
        return new Sky(context);
    }

    public static Drawable row(Context context, boolean isFirst, boolean isLast) {
        int press = (accent(context) & 0x00FFFFFF) | (PRESS_ALPHA << 24);
        return new RippleDrawable(
                ColorStateList.valueOf(press),
                rowCard(context, isFirst, isLast),
                new Row(context, 0xFFFFFFFF, 0, isFirst, isLast));
    }

    public static Drawable rowCard(Context context, boolean isFirst, boolean isLast) {
        return new Row(context, card(context), line(context), isFirst, isLast);
    }

    public static Drawable back(Context context) {
        Drawable arrow = assumeNonNull(context.getDrawable(R.drawable.kite_page_back)).mutate();
        arrow.setTint(text(context));
        arrow.setAutoMirrored(true);
        return arrow;
    }

    public static Drawable tile(Context context) {
        GradientDrawable tile = new GradientDrawable();
        tile.setColor(0x21000000 | (accent(context) & 0xFFFFFF));
        tile.setCornerRadius(dp(context, TILE_CORNER_DP));
        return tile;
    }

    public static Drawable sign(Context context, int sign) {
        return assumeNonNull(context.getDrawable(signId(sign)));
    }

    private static @DrawableRes int signId(int sign) {
        switch (sign) {
            case OPEN:
                return R.drawable.kite_sign_open;
            case KEEP:
                return R.drawable.kite_sign_keep;
            case REMOVE:
                return R.drawable.kite_sign_remove;
            case DELETE:
                return R.drawable.kite_sign_delete;
            case PAUSE:
                return R.drawable.kite_sign_pause;
            default:
                return R.drawable.kite_sign_resume;
        }
    }

    public static @StyleRes int titleStyleId() {
        return R.style.TextAppearance_KitePageTitle;
    }

    public static @FontRes int lettersId() {
        return R.font.kite_ui;
    }

    public static Typeface letters(Context context) {
        return context.getResources().getFont(lettersId());
    }

    public static Typeface titleLetters(Context context) {
        return context.getResources().getFont(R.font.kite_title);
    }

    public static void writeTitle(TextView title) {
        Context context = title.getContext();
        title.setTypeface(titleLetters(context));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, TITLE_SP);
        title.setTextColor(text(context));
    }

    public static void writeLabel(TextView label) {
        Context context = label.getContext();
        label.setTypeface(Typeface.create(letters(context), LABEL_WEIGHT, false));
        label.setTextSize(TypedValue.COMPLEX_UNIT_SP, LABEL_SP);
        label.setTextColor(quietText(context));
        label.setAllCaps(false);
    }

    public static int dp(Context context, float dp) {
        return Math.round(dp * context.getResources().getDisplayMetrics().density);
    }

    private static int look(Context context) {
        int mode =
                context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        if (mode != Configuration.UI_MODE_NIGHT_YES) return DAY;
        boolean isBlack =
                ContextUtils.getAppSharedPreferences().getBoolean(OLED_SETTING, false);
        return isBlack ? OLED : NIGHT;
    }

    private abstract static class Drawn extends Drawable {
        @Override
        public void setAlpha(int alpha) {}

        @Override
        public void setColorFilter(@Nullable ColorFilter filter) {}

        @Override
        public int getOpacity() {
            return PixelFormat.TRANSLUCENT;
        }
    }

    private static final class Sky extends Drawn {
        private final Paint mPaint = new Paint();
        private final int mHeight;
        private final int mTop;
        private final int mGround;

        Sky(Context context) {
            mHeight = dp(context, SKY_DP);
            mTop = skyTop(context);
            mGround = ground(context);
        }

        @Override
        protected void onBoundsChange(Rect bounds) {
            mPaint.setShader(
                    new LinearGradient(
                            0f,
                            bounds.top,
                            0f,
                            bounds.top + mHeight,
                            mTop,
                            mGround,
                            Shader.TileMode.CLAMP));
        }

        @Override
        public void draw(Canvas canvas) {
            canvas.drawRect(getBounds(), mPaint);
        }
    }

    private static final class Row extends Drawn {
        private final Paint mFill = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint mEdge = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path mShape = new Path();
        private final Path mOutline = new Path();
        private final float mCorner;
        private final float mStroke;
        private final boolean mIsFirst;
        private final boolean mIsLast;

        Row(
                Context context,
                @ColorInt int fill,
                @ColorInt int line,
                boolean isFirst,
                boolean isLast) {
            mCorner = dp(context, CORNER_DP);
            mStroke = Math.max(1, dp(context, 1));
            mIsFirst = isFirst;
            mIsLast = isLast;
            mFill.setColor(fill);
            mEdge.setColor(line);
            mEdge.setStyle(Paint.Style.STROKE);
            mEdge.setStrokeWidth(mStroke);
        }

        @Override
        protected void onBoundsChange(Rect bounds) {
            float top = mIsFirst ? bounds.top : bounds.top - 2 * mCorner;
            float bottom = mIsLast ? bounds.bottom : bounds.bottom + 2 * mCorner;
            float half = mStroke / 2;
            mShape.reset();
            mShape.addRoundRect(
                    bounds.left, top, bounds.right, bottom, mCorner, mCorner, Path.Direction.CW);
            mOutline.reset();
            mOutline.addRoundRect(
                    bounds.left + half,
                    top + half,
                    bounds.right - half,
                    bottom - half,
                    mCorner - half,
                    mCorner - half,
                    Path.Direction.CW);
        }

        @Override
        public void draw(Canvas canvas) {
            Rect bounds = getBounds();
            int saved = canvas.save();
            canvas.clipRect(bounds);
            canvas.drawPath(mShape, mFill);
            canvas.drawPath(mOutline, mEdge);
            if (!mIsFirst) {
                float line = bounds.top + mStroke / 2;
                canvas.drawLine(bounds.left + mStroke, line, bounds.right - mStroke, line, mEdge);
            }
            canvas.restoreToCount(saved);
        }
    }
}
