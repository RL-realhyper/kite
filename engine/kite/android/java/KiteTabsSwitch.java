package org.chromium.chrome.browser.hub;

import android.animation.ValueAnimator;
import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.PathInterpolator;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.graphics.ColorUtils;

import org.chromium.chrome.browser.toolbar.top.KiteTabsLook;
import org.chromium.chrome.browser.ui.actions.button.FullButtonData;

import java.util.List;

final class KiteTabsSwitch extends ViewGroup {
    private static final int SIDES = 2;
    private static final int PADDING_DP = 4;
    private static final int HEIGHT_DP = 48;
    private static final int THUMB_DP = HEIGHT_DP - 2 * PADDING_DP;
    private static final int SIDE_DP = 13;
    private static final int GAP_DP = 7;
    private static final int ICON_DP = 19;
    private static final int TEXT_SP = 14;
    private static final int SLIDE_MS = 420;
    private static final int QUIET_ALPHA = 0xB8;
    private static final PathInterpolator SLIDE = new PathInterpolator(0.05f, 0.7f, 0.1f, 1f);

    private final View mThumb;
    private final LinearLayout[] mSides = new LinearLayout[SIDES];
    private List<FullButtonData> mPanes;
    private int mOpen;
    private float mPlace;
    private ValueAnimator mSlide;

    KiteTabsSwitch(Context context) {
        super(context);
        mThumb = new View(context);
        addView(mThumb);
        for (int side = 0; side < SIDES; side++) {
            mSides[side] = newSide(context, side);
            addView(mSides[side]);
        }
        setVisibility(GONE);
    }

    private LinearLayout newSide(Context context, int side) {
        ImageView icon = new ImageView(context);
        icon.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        TextView count = new TextView(context, null, 0, R.style.TextAppearance_TextMediumThick_Primary);
        count.setTextSize(TEXT_SP);
        count.setSingleLine(true);
        count.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        LinearLayout.LayoutParams afterIcon =
                new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        afterIcon.setMarginStart(dp(GAP_DP));

        LinearLayout button = new LinearLayout(context);
        button.setGravity(Gravity.CENTER);
        button.setPadding(dp(SIDE_DP), 0, dp(SIDE_DP), 0);
        button.addView(icon, new LinearLayout.LayoutParams(dp(ICON_DP), dp(ICON_DP)));
        button.addView(count, afterIcon);
        button.setFocusable(true);
        button.setOnClickListener(view -> press(side));
        return button;
    }

    private void press(int side) {
        if (mPanes != null && side != mOpen) mPanes.get(side).onPress(mSides[side]);
    }

    void show(List<FullButtonData> panes, int open) {
        if (panes == null || panes.size() != SIDES || open < 0 || open >= SIDES) {
            setVisibility(GONE);
            return;
        }
        boolean isMoving = isShown() && open != mOpen;
        mPanes = panes;
        mOpen = open;
        boolean isPrivate = open == 1;
        Context context = getContext();
        int text = KiteTabsLook.text(context, isPrivate);
        setBackground(
                KiteTabsLook.pill(
                        context,
                        isPrivate,
                        KiteTabsLook.paneSwitch(context, isPrivate),
                        HEIGHT_DP / 2f));
        mThumb.setBackground(
                KiteTabsLook.pill(
                        context, isPrivate, KiteTabsLook.card(context, isPrivate), THUMB_DP / 2f));
        for (int side = 0; side < SIDES; side++) {
            int colour = side == open ? text : ColorUtils.setAlphaComponent(text, QUIET_ALPHA);
            LinearLayout button = mSides[side];
            button.setContentDescription(panes.get(side).resolveContentDescription(context));
            button.setSelected(side == open);
            ((ImageView) button.getChildAt(0))
                    .setImageDrawable(KiteTabsLook.icon(context, side == 1, colour));
            TextView count = (TextView) button.getChildAt(1);
            count.setText(KiteTabsBar.count(panes.get(side), context));
            count.setTextColor(colour);
        }
        setVisibility(VISIBLE);
        slideTo(open, isMoving);
    }

    private void slideTo(int side, boolean isMoving) {
        if (mSlide != null) mSlide.cancel();
        if (!isMoving) {
            place(side);
            return;
        }
        mSlide = ValueAnimator.ofFloat(mPlace, side);
        mSlide.setDuration(SLIDE_MS);
        mSlide.setInterpolator(SLIDE);
        mSlide.addUpdateListener(animator -> place((float) animator.getAnimatedValue()));
        mSlide.start();
    }

    private void place(float side) {
        mPlace = side;
        boolean isMirrored = getLayoutDirection() == LAYOUT_DIRECTION_RTL;
        mThumb.setTranslationX(mThumb.getWidth() * (isMirrored ? 1f - side : side));
    }

    @Override
    protected void onMeasure(int widthSpec, int heightSpec) {
        int height = MeasureSpec.makeMeasureSpec(dp(THUMB_DP), MeasureSpec.EXACTLY);
        int width = 0;
        for (LinearLayout side : mSides) {
            side.measure(MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED), height);
            width = Math.max(width, side.getMeasuredWidth());
        }
        int same = MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY);
        mThumb.measure(same, height);
        for (LinearLayout side : mSides) side.measure(same, height);
        setMeasuredDimension(SIDES * width + 2 * dp(PADDING_DP), dp(HEIGHT_DP));
    }

    @Override
    protected void onLayout(boolean changed, int left, int top, int right, int bottom) {
        int padding = dp(PADDING_DP);
        int width = (right - left - 2 * padding) / SIDES;
        int end = padding + dp(THUMB_DP);
        boolean isMirrored = getLayoutDirection() == LAYOUT_DIRECTION_RTL;
        mThumb.layout(padding, padding, padding + width, end);
        for (int side = 0; side < SIDES; side++) {
            int start = padding + width * (isMirrored ? SIDES - 1 - side : side);
            mSides[side].layout(start, padding, start + width, end);
        }
        place(mPlace);
    }

    private int dp(int size) {
        return Math.round(size * getResources().getDisplayMetrics().density);
    }
}
