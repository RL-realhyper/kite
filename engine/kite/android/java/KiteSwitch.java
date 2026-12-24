package org.chromium.chrome.browser.toolbar.top;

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

import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.toolbar.R;

import java.util.function.IntConsumer;

@NullMarked
public class KiteSwitch extends ViewGroup {
    protected static final int SIDES = 2;
    private static final int PADDING_DP = 4;
    private static final int SIDE_DP = 13;
    private static final int GAP_DP = 7;
    private static final int ICON_DP = 19;
    private static final int TEXT_SP = 14;
    private static final int SLIDE_MS = 420;
    private static final int QUIET_ALPHA = 0xB8;
    private static final PathInterpolator SLIDE = new PathInterpolator(0.05f, 0.7f, 0.1f, 1f);

    private final int mHeightDp;
    private final View mThumb;
    private final LinearLayout[] mSides = new LinearLayout[SIDES];
    private @Nullable IntConsumer mPress;
    private @Nullable ValueAnimator mSlide;
    private int mOpen;
    private float mPlace;

    public KiteSwitch(Context context, int heightDp) {
        super(context);
        mHeightDp = heightDp;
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
        TextView count =
                new TextView(context, null, 0, R.style.TextAppearance_TextMediumThick_Primary);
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
        if (mPress != null && side != mOpen) mPress.accept(side);
    }

    public void setOnPress(IntConsumer press) {
        mPress = press;
    }

    protected View side(int side) {
        return mSides[side];
    }

    public void show(int open, String[] counts, CharSequence[] names) {
        boolean isMoving = isShown() && open != mOpen;
        mOpen = open;
        boolean isPrivate = open == 1;
        Context context = getContext();
        int text = KiteTabsLook.text(context, isPrivate);
        setBackground(
                KiteTabsLook.pill(
                        context,
                        isPrivate,
                        KiteTabsLook.paneSwitch(context, isPrivate),
                        mHeightDp / 2f));
        mThumb.setBackground(
                KiteTabsLook.pill(
                        context, isPrivate, KiteTabsLook.card(context, isPrivate), thumbDp() / 2f));
        for (int side = 0; side < SIDES; side++) {
            int colour = side == open ? text : ColorUtils.setAlphaComponent(text, QUIET_ALPHA);
            LinearLayout button = mSides[side];
            button.setContentDescription(names[side]);
            button.setSelected(side == open);
            ((ImageView) button.getChildAt(0))
                    .setImageDrawable(KiteTabsLook.icon(context, side == 1, colour));
            TextView count = (TextView) button.getChildAt(1);
            count.setText(counts[side]);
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
        ValueAnimator slide = ValueAnimator.ofFloat(mPlace, side);
        slide.setDuration(SLIDE_MS);
        slide.setInterpolator(SLIDE);
        slide.addUpdateListener(animator -> place((float) animator.getAnimatedValue()));
        slide.start();
        mSlide = slide;
    }

    private void place(float side) {
        mPlace = side;
        boolean isMirrored = getLayoutDirection() == LAYOUT_DIRECTION_RTL;
        mThumb.setTranslationX(mThumb.getWidth() * (isMirrored ? 1f - side : side));
    }

    @Override
    protected void onMeasure(int widthSpec, int heightSpec) {
        int height = MeasureSpec.makeMeasureSpec(dp(thumbDp()), MeasureSpec.EXACTLY);
        int padding = 2 * dp(PADDING_DP);
        int width = 0;
        if (MeasureSpec.getMode(widthSpec) == MeasureSpec.EXACTLY) {
            width = Math.max(0, MeasureSpec.getSize(widthSpec) - padding) / SIDES;
        } else {
            for (LinearLayout side : mSides) {
                side.measure(MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED), height);
                width = Math.max(width, side.getMeasuredWidth());
            }
        }
        int same = MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY);
        mThumb.measure(same, height);
        for (LinearLayout side : mSides) side.measure(same, height);
        setMeasuredDimension(SIDES * width + padding, dp(mHeightDp));
    }

    @Override
    protected void onLayout(boolean changed, int left, int top, int right, int bottom) {
        int padding = dp(PADDING_DP);
        int width = (right - left - 2 * padding) / SIDES;
        int end = padding + dp(thumbDp());
        boolean isMirrored = getLayoutDirection() == LAYOUT_DIRECTION_RTL;
        mThumb.layout(padding, padding, padding + width, end);
        for (int side = 0; side < SIDES; side++) {
            int start = padding + width * (isMirrored ? SIDES - 1 - side : side);
            mSides[side].layout(start, padding, start + width, end);
        }
        place(mPlace);
    }

    private int thumbDp() {
        return mHeightDp - 2 * PADDING_DP;
    }

    private int dp(int size) {
        return Math.round(size * getResources().getDisplayMetrics().density);
    }
}
