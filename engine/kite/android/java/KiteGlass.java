package org.chromium.chrome.browser.ntp;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.view.View;
import android.view.ViewTreeObserver;
import android.widget.ImageView;
import android.widget.TextView;

import org.chromium.chrome.R;
import org.chromium.chrome.browser.night_mode.KiteLook;
import org.chromium.chrome.browser.ntp_customization.NtpCustomizationConfigManager;
import org.chromium.chrome.browser.ntp_customization.NtpCustomizationConfigManager.HomepageStateListener;
import org.chromium.chrome.browser.ntp_customization.theme.chrome_colors.NtpThemeColorInfo;
import org.chromium.chrome.browser.ntp_customization.theme.upload_image.BackgroundImageInfo;
import org.chromium.chrome.browser.suggestions.tile.SuggestionsTileView;
import org.chromium.ui.util.KitePage;

import java.lang.ref.WeakReference;
import java.util.Locale;

public class KiteGlass extends Drawable {
    private static final int TILE_CORNER_DP = 20;
    private static final int LETTER_DP = 22;
    private static final int LETTER_WEIGHT = 600;
    private static final int NAME_WEIGHT = 500;
    private static final int SMALLEST_SIDE = 20;
    private static final int SMOOTHING = 4;
    private static final float LIT_EDGE = 0.45f;

    private static final int[] DAY = {0x9EFFFFFF, 0x57FFFFFF, 0xE6FFFFFF, 0x80FFFFFF};
    private static final int[] NIGHT = {0x29FFFFFF, 0x12FFFFFF, 0x4DFFFFFF, 0x1FFFFFFF};
    private static final int[] OLED = {0x17FFFFFF, 0x0BFFFFFF, 0x2EFFFFFF, 0x17FFFFFF};
    private static final int[] PICTURE = {0x3DFFFFFF, 0x1AFFFFFF, 0x73FFFFFF, 0x2BFFFFFF};
    private static final int PICTURE_TINT = 0x520C1434;

    private static WeakReference<Bitmap> sPicture = new WeakReference<>(null);
    private static Bitmap sFrosted;

    private final View mView;
    private final Runnable mOnLookChanged;
    private final float mCorner;
    private final float mEdgeWidth;
    private final Paint mFrost = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Paint mTint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mFill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mEdge = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF mShape = new RectF();
    private final Matrix mPlacement = new Matrix();
    private final int[] mPlace = new int[2];
    private final int[] mDrawnPlace = new int[2];
    private final int[] mPicturePlace = new int[2];

    private BackgroundImageInfo mPictureInfo;
    private BitmapShader mPictureShader;
    private View mPictureView;
    private float mPictureScaleX;
    private float mPictureScaleY;

    private final ViewTreeObserver.OnPreDrawListener mMoveListener =
            () -> {
                if (mPictureShader != null) redrawIfMoved();
                return true;
            };

    private final HomepageStateListener mPictureListener =
            new HomepageStateListener() {
                @Override
                public void onBackgroundImageChanged(
                        Bitmap picture,
                        BackgroundImageInfo info,
                        boolean fromInitialization,
                        int oldType,
                        int newType) {
                    showPicture(picture, info);
                }

                @Override
                public void onBackgroundColorChanged(
                        NtpThemeColorInfo colour,
                        int backgroundColour,
                        boolean fromInitialization,
                        int oldType,
                        int newType) {
                    showPicture(null, null);
                }

                @Override
                public void onBackgroundReset(int oldType) {
                    showPicture(null, null);
                }
            };

    private KiteGlass(View view, int cornerDp, Runnable onLookChanged) {
        mView = view;
        mOnLookChanged = onLookChanged;
        float density = view.getResources().getDisplayMetrics().density;
        mCorner = cornerDp * density;
        mEdgeWidth = density;
        mEdge.setStyle(Paint.Style.STROKE);
        mEdge.setStrokeWidth(mEdgeWidth);
        mTint.setColor(PICTURE_TINT);
        view.setBackground(this);
        view.addOnAttachStateChangeListener(
                new View.OnAttachStateChangeListener() {
                    @Override
                    public void onViewAttachedToWindow(View attached) {
                        startWatching();
                    }

                    @Override
                    public void onViewDetachedFromWindow(View detached) {
                        stopWatching();
                    }
                });
        if (view.isAttachedToWindow()) startWatching();
    }

    static void dress(View view, int cornerDp, Runnable onLookChanged) {
        new KiteGlass(view, cornerDp, onLookChanged);
    }

    public static Runnable dressTile(View tile) {
        View background = tile.findViewById(R.id.tile_view_icon_background);
        TextView title = tile.findViewById(R.id.tile_view_title);
        ImageView icon = tile.findViewById(R.id.tile_view_icon);
        ImageView pin = tile.findViewById(R.id.pinned_shortcut_badge);
        if (title != null) KiteHomeHeader.letter(title, NAME_WEIGHT);
        Runnable recolour =
                () -> {
                    boolean picture = KiteDailyPhoto.isPictureShown();
                    if (title != null) {
                        KiteHomeHeader.colour(title, picture, R.color.kite_home_text);
                    }
                    Context context = tile.getContext();
                    ColorStateList drawing =
                            ColorStateList.valueOf(
                                    picture
                                            ? Color.WHITE
                                            : context.getColor(R.color.kite_home_letter));
                    if (icon != null && icon.getImageTintList() != null) {
                        if (title != null) useKiteDrawing(tile, icon, title.getText());
                        icon.setImageTintList(drawing);
                    }
                    if (pin != null) pin.setImageTintList(drawing);
                };
        if (background != null) new KiteGlass(background, TILE_CORNER_DP, recolour);
        recolour.run();
        return recolour;
    }

    private static void useKiteDrawing(View tile, ImageView icon, CharSequence name) {
        if (!(icon.getDrawable() instanceof BitmapDrawable) || name.length() == 0) return;
        if (isSite(tile)) {
            icon.setImageDrawable(new Letter(icon.getContext(), name.toString()));
        } else {
            icon.setImageResource(R.drawable.kite_plus);
        }
    }

    private static boolean isSite(View tile) {
        return !(tile instanceof SuggestionsTileView)
                || ((SuggestionsTileView) tile).getData() != null;
    }

    private void startWatching() {
        mView.getViewTreeObserver().addOnPreDrawListener(mMoveListener);
        NtpCustomizationConfigManager.getInstance()
                .addListener(mPictureListener, mView.getContext(), false);
        mOnLookChanged.run();
    }

    private void stopWatching() {
        mView.getViewTreeObserver().removeOnPreDrawListener(mMoveListener);
        NtpCustomizationConfigManager.getInstance().removeListener(mPictureListener);
        mPictureView = null;
    }

    private void showPicture(Bitmap picture, BackgroundImageInfo info) {
        Bitmap frosted = picture == null || info == null ? null : frosted(picture);
        mPictureInfo = frosted == null ? null : info;
        mPictureShader =
                frosted == null
                        ? null
                        : new BitmapShader(frosted, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        mFrost.setShader(mPictureShader);
        if (frosted != null) {
            mPictureScaleX = (float) picture.getWidth() / frosted.getWidth();
            mPictureScaleY = (float) picture.getHeight() / frosted.getHeight();
        }
        light(getBounds());
        mOnLookChanged.run();
        invalidateSelf();
    }

    private static Bitmap frosted(Bitmap picture) {
        if (sPicture.get() == picture && sFrosted != null) return sFrosted;
        Bitmap small = picture;
        while (Math.min(small.getWidth(), small.getHeight()) >= SMALLEST_SIDE * 2) {
            small =
                    Bitmap.createScaledBitmap(
                            small, small.getWidth() / 2, small.getHeight() / 2, true);
        }
        sFrosted =
                Bitmap.createScaledBitmap(
                        small, small.getWidth() * SMOOTHING, small.getHeight() * SMOOTHING, true);
        sPicture = new WeakReference<>(picture);
        return sFrosted;
    }

    private int[] colours() {
        if (mPictureShader != null) return PICTURE;
        if (!KiteSky.isNight(mView.getContext())) return DAY;
        return KiteLook.isOled() ? OLED : NIGHT;
    }

    private void light(Rect bounds) {
        if (bounds.isEmpty()) return;
        int[] colours = colours();
        mFill.setShader(
                new LinearGradient(
                        0f,
                        bounds.top,
                        0f,
                        bounds.bottom,
                        colours[0],
                        colours[1],
                        Shader.TileMode.CLAMP));
        mEdge.setShader(
                new LinearGradient(
                        0f,
                        bounds.top,
                        0f,
                        bounds.top + bounds.height() * LIT_EDGE,
                        colours[2],
                        colours[3],
                        Shader.TileMode.CLAMP));
    }

    private void findPlace() {
        if (mPictureView == null || !mPictureView.isAttachedToWindow()) {
            mPictureView =
                    mView.getRootView().findViewById(R.id.ntp_customization_background_image_layout);
        }
        mPicturePlace[0] = 0;
        mPicturePlace[1] = 0;
        if (mPictureView != null) mPictureView.getLocationInWindow(mPicturePlace);
        mView.getLocationInWindow(mPlace);
        mPlace[0] -= mPicturePlace[0];
        mPlace[1] -= mPicturePlace[1];
    }

    private void redrawIfMoved() {
        findPlace();
        if (mPlace[0] != mDrawnPlace[0] || mPlace[1] != mDrawnPlace[1]) invalidateSelf();
    }

    private void placePicture() {
        findPlace();
        mDrawnPlace[0] = mPlace[0];
        mDrawnPlace[1] = mPlace[1];
        int orientation = mView.getResources().getConfiguration().orientation;
        mPlacement.set(mPictureInfo.getMatrix(orientation));
        mPlacement.preScale(mPictureScaleX, mPictureScaleY);
        mPlacement.postTranslate(-mPlace[0], -mPlace[1]);
        mPictureShader.setLocalMatrix(mPlacement);
    }

    @Override
    protected void onBoundsChange(Rect bounds) {
        light(bounds);
    }

    @Override
    public void draw(Canvas canvas) {
        mShape.set(getBounds());
        if (mPictureShader != null) {
            placePicture();
            canvas.drawRoundRect(mShape, mCorner, mCorner, mFrost);
            canvas.drawRoundRect(mShape, mCorner, mCorner, mTint);
        }
        canvas.drawRoundRect(mShape, mCorner, mCorner, mFill);
        float half = mEdgeWidth / 2;
        mShape.inset(half, half);
        canvas.drawRoundRect(mShape, mCorner - half, mCorner - half, mEdge);
    }

    @Override
    public void setAlpha(int alpha) {}

    @Override
    public void setColorFilter(ColorFilter filter) {}

    @Override
    public int getOpacity() {
        return PixelFormat.TRANSLUCENT;
    }

    private static final class Letter extends Drawable {
        private final String mLetter;
        private final Paint mInk = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Rect mSize = new Rect();

        Letter(Context context, String name) {
            mLetter =
                    name.substring(0, name.offsetByCodePoints(0, 1))
                            .toUpperCase(Locale.getDefault());
            Typeface letters = KitePage.letters(context);
            mInk.setTypeface(Typeface.create(letters, LETTER_WEIGHT, false));
            mInk.setTextSize(LETTER_DP * context.getResources().getDisplayMetrics().density);
            mInk.getTextBounds(mLetter, 0, mLetter.length(), mSize);
        }

        @Override
        public void draw(Canvas canvas) {
            Rect bounds = getBounds();
            canvas.drawText(
                    mLetter,
                    bounds.exactCenterX() - mSize.exactCenterX(),
                    bounds.exactCenterY() - mSize.exactCenterY(),
                    mInk);
        }

        @Override
        public void setTintList(ColorStateList tint) {
            if (tint != null) mInk.setColor(tint.getDefaultColor());
            invalidateSelf();
        }

        @Override
        public void setAlpha(int alpha) {
            mInk.setAlpha(alpha);
        }

        @Override
        public void setColorFilter(ColorFilter filter) {
            mInk.setColorFilter(filter);
        }

        @Override
        public int getOpacity() {
            return PixelFormat.TRANSLUCENT;
        }
    }
}
