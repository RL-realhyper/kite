package org.chromium.chrome.browser.ntp;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;

import org.chromium.chrome.browser.night_mode.KiteLook;
import org.chromium.chrome.browser.tab.Tab;
import org.chromium.components.browser_ui.styles.SemanticColorUtils;

public class KiteSky extends Drawable {
    private static final int[] DAY = {
        0xFF9FC9FF, 0xFF9FC9FF, 0xFFCFE4FF, 0xFFF1E9FF, 0xFFFFE3EC
    };
    private static final float[] DAY_STOPS = {0f, 0.09f, 0.42f, 0.74f, 1f};
    private static final int[] NIGHT = {
        0xFF070B1C, 0xFF070B1C, 0xFF141B3D, 0xFF3A3470, 0xFF6B4A7E
    };
    private static final int[] PRIVATE = {
        0xFF070B1C, 0xFF070B1C, 0xFF0F1433, 0xFF1F1B4A, 0xFF322C66
    };
    private static final int[] OLED = {
        0xFF000000, 0xFF000000, 0xFF000000, 0xFF04060E, 0xFF0B0F20
    };
    private static final float[] NIGHT_STOPS = {0f, 0.09f, 0.45f, 0.82f, 1f};

    private static final float[][] CLOUDS = {
        {0.04f, 0.40f, 0.46f, 0.055f},
        {0.82f, 0.56f, 0.40f, 0.050f},
        {0.20f, 0.72f, 0.36f, 0.040f},
    };
    private static final float[][] STARS = {
        {0.08f, 0.06f, 1.4f}, {0.22f, 0.15f, 1.0f}, {0.35f, 0.05f, 1.2f}, {0.47f, 0.21f, 0.9f},
        {0.58f, 0.09f, 1.5f}, {0.69f, 0.26f, 1.0f}, {0.80f, 0.13f, 1.2f}, {0.93f, 0.07f, 1.0f},
        {0.14f, 0.31f, 1.1f}, {0.40f, 0.36f, 0.9f}, {0.88f, 0.35f, 1.3f}, {0.63f, 0.41f, 0.8f},
    };

    private final int[] mColours;
    private final boolean mNight;
    private final float mDensity;
    private final Paint mSkyPaint = new Paint();
    private final Paint mCloudPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mStarPaint = new Paint(Paint.ANTI_ALIAS_FLAG);

    public KiteSky(Context context) {
        this(context, isNight(context), NIGHT);
    }

    private KiteSky(Context context, boolean night, int[] nightColours) {
        boolean oled = night && KiteLook.isOled();
        mNight = night;
        mColours = oled ? OLED : night ? nightColours : DAY;
        mDensity = context.getResources().getDisplayMetrics().density;
        int middle = oled ? 0x12A9B8FF : night ? 0x24A9B8FF : 0xA6FFFFFF;
        mCloudPaint.setShader(
                new RadialGradient(0f, 0f, 1f, middle, Color.TRANSPARENT, Shader.TileMode.CLAMP));
        mStarPaint.setColor(0xB3F5F7FF);
    }

    public static KiteSky forPrivateTabs(Context context) {
        return new KiteSky(context, true, PRIVATE);
    }

    public static int privateHorizon() {
        int[] colours = KiteLook.isOled() ? OLED : PRIVATE;
        return colours[colours.length - 1];
    }

    public static int horizon(Context context) {
        int[] colours = coloursNow(context);
        return colours[colours.length - 1];
    }

    public static int below(Context context, Tab tab, int barColour) {
        int horizon = horizon(context);
        boolean isHome = tab != null && tab.getBackgroundColor() == horizon;
        boolean isPlainBar =
                barColour == SemanticColorUtils.getDefaultBgColor(context)
                        || barColour == SemanticColorUtils.getBottomSystemNavColor(context);
        return isHome && isPlainBar ? horizon : barColour;
    }

    public static int zenith(Context context) {
        return coloursNow(context)[0];
    }

    private static int[] coloursNow(Context context) {
        if (!isNight(context)) return DAY;
        return KiteLook.isOled() ? OLED : NIGHT;
    }

    public static boolean isNight(Context context) {
        int mode =
                context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    @Override
    protected void onBoundsChange(Rect bounds) {
        mSkyPaint.setShader(
                new LinearGradient(
                        0f,
                        bounds.top,
                        0f,
                        bounds.bottom,
                        mColours,
                        mNight ? NIGHT_STOPS : DAY_STOPS,
                        Shader.TileMode.CLAMP));
    }

    @Override
    public void draw(Canvas canvas) {
        Rect bounds = getBounds();
        canvas.drawRect(bounds, mSkyPaint);
        if (mNight) {
            for (float[] star : STARS) {
                canvas.drawCircle(
                        bounds.left + star[0] * bounds.width(),
                        bounds.top + star[1] * bounds.height(),
                        star[2] * mDensity,
                        mStarPaint);
            }
        }
        for (float[] cloud : CLOUDS) {
            canvas.save();
            canvas.translate(
                    bounds.left + cloud[0] * bounds.width(),
                    bounds.top + cloud[1] * bounds.height());
            canvas.scale(cloud[2] * bounds.width(), cloud[3] * bounds.height());
            canvas.drawCircle(0f, 0f, 1f, mCloudPaint);
            canvas.restore();
        }
    }

    @Override
    public void setAlpha(int alpha) {}

    @Override
    public void setColorFilter(ColorFilter filter) {}

    @Override
    public int getOpacity() {
        return PixelFormat.OPAQUE;
    }
}
