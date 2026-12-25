package org.chromium.chrome.browser.kite;

import android.animation.TimeInterpolator;
import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.view.View;
import android.view.animation.PathInterpolator;

import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.toolbar.top.KiteBackdrop;
import org.chromium.chrome.browser.toolbar.top.KiteTabsLook;
import org.chromium.chrome.browser.ui.vertical_tabs.VerticalTabUtils;

import java.util.function.IntConsumer;

@NullMarked
public final class KitePageFrame extends View {
    private static final int GAP_DP = 12;
    private static final int CORNER_DP = 22;
    private static final int SLIDE_MS = 350;
    private static final int ARRIVE_MS = 360;
    private static final float SMALLER = 0.035f;
    private static final TimeInterpolator SLIDE = new PathInterpolator(0.45f, 0f, 0.12f, 1f);
    private static final TimeInterpolator ARRIVE = new PathInterpolator(0.05f, 0.7f, 0.1f, 1f);

    private final int mGap;
    private final float mCorner;
    private final RectF mWindow = new RectF();
    private final RectF mPage = new RectF();
    private final Paint mRim = new Paint(Paint.ANTI_ALIAS_FLAG);
    private KiteBackdrop mSky;
    private @Nullable ValueAnimator mSlide;
    private @Nullable ValueAnimator mArrival;
    private float mAway;
    private boolean mIsPrivate;
    private int mLeft;
    private int mTop;
    private int mRight;

    public static boolean fits(Context context) {
        return VerticalTabUtils.isTablet(context);
    }

    public KitePageFrame(Context context) {
        super(context);
        float density = getResources().getDisplayMetrics().density;
        mGap = Math.round(GAP_DP * density);
        mCorner = CORNER_DP * density;
        mLeft = mGap;
        mRight = mGap;
        mSky = new KiteBackdrop(this, false);
        mRim.setStyle(Paint.Style.STROKE);
        mRim.setStrokeWidth(Math.max(1f, density));
        mRim.setColor(KiteTabsLook.line(context, false));
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    @Nullable Rect pageInWindow() {
        if (!isAttachedToWindow() || getWidth() == 0) return null;
        int[] spot = new int[2];
        getLocationInWindow(spot);
        return new Rect(
                spot[0] + mLeft,
                spot[1] + mTop,
                spot[0] + getWidth() - mRight,
                spot[1] + getHeight() - mGap);
    }

    @Override
    protected void onSizeChanged(int width, int height, int oldWidth, int oldHeight) {
        super.onSizeChanged(width, height, oldWidth, oldHeight);
        post(() -> KitePanelWindow.follow(this));
    }

    public int gap() {
        return mGap;
    }

    public int left() {
        return mLeft;
    }

    public void setPrivate(boolean isPrivate) {
        if (isPrivate == mIsPrivate) return;
        mIsPrivate = isPrivate;
        mSky = new KiteBackdrop(this, isPrivate);
        mRim.setColor(KiteTabsLook.line(getContext(), isPrivate));
        invalidate();
    }

    public void setPageTop(int top) {
        if (top == mTop) return;
        mTop = top;
        invalidate();
        KitePanelWindow.follow(this);
    }

    public void setPageSides(int left, int right) {
        stopSliding();
        mRight = right;
        moveTo(left);
        KitePanelWindow.follow(this);
    }

    public void slideTo(int left, IntConsumer follow) {
        stopSliding();
        if (left == mLeft || !ValueAnimator.areAnimatorsEnabled()) return;
        ValueAnimator slide = ValueAnimator.ofInt(mLeft, left);
        slide.setDuration(SLIDE_MS);
        slide.setInterpolator(SLIDE);
        slide.addUpdateListener(
                animator -> {
                    int place = (int) animator.getAnimatedValue();
                    moveTo(place);
                    follow.accept(place);
                });
        slide.start();
        mSlide = slide;
    }

    public void arrive() {
        if (mArrival != null) mArrival.cancel();
        if (!ValueAnimator.areAnimatorsEnabled() || !isShown()) return;
        ValueAnimator arrival = ValueAnimator.ofFloat(1f, 0f);
        arrival.setDuration(ARRIVE_MS);
        arrival.setInterpolator(ARRIVE);
        arrival.addUpdateListener(
                animator -> {
                    mAway = (float) animator.getAnimatedValue();
                    invalidate();
                });
        arrival.start();
        mArrival = arrival;
    }

    private void stopSliding() {
        if (mSlide != null) mSlide.cancel();
        mSlide = null;
    }

    private void moveTo(int left) {
        mLeft = left;
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        mPage.set(mLeft, mTop, getWidth() - mRight, getHeight() - mGap);
        if (mPage.isEmpty()) return;
        mPage.inset(mAway * SMALLER * mPage.width(), mAway * SMALLER * mPage.height());
        mWindow.set(-1f, -1f, getWidth() + 1f, getHeight() + 1f);
        Paint sky = mSky.paint();
        canvas.drawDoubleRoundRect(mWindow, 0f, 0f, mPage, mCorner, mCorner, sky);
        if (mAway > 0f) {
            sky.setAlpha(Math.round(255 * mAway));
            canvas.drawRoundRect(mPage, mCorner, mCorner, sky);
            sky.setAlpha(255);
        }
        canvas.drawRoundRect(mPage, mCorner, mCorner, mRim);
    }

    @Override
    protected void onDetachedFromWindow() {
        stopSliding();
        if (mArrival != null) mArrival.cancel();
        mAway = 0f;
        super.onDetachedFromWindow();
    }
}
