package org.chromium.chrome.browser.ntp;

import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.text.format.DateUtils;
import android.util.AttributeSet;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.recyclerview.widget.RecyclerView;

import org.chromium.base.ContextUtils;
import org.chromium.chrome.R;
import org.chromium.chrome.browser.ntp_customization.NtpCustomizationConfigManager;
import org.chromium.chrome.browser.ntp_customization.NtpCustomizationConfigManager.HomepageStateListener;
import org.chromium.chrome.browser.ntp_customization.theme.upload_image.BackgroundImageInfo;
import org.chromium.ui.util.KitePage;

import java.util.Calendar;

public class KiteHomeHeader extends FrameLayout {
    private static final int TABLET_WIDTH_DP = 600;
    private static final int SIDE_DP = 22;
    private static final int TOP_DP = 36;
    private static final int TABLET_TOP_DP = 76;
    private static final int CLOSER_DP = 6;
    private static final int TABLET_CLOSER_DP = 4;
    private static final int GREETING_SP = 46;
    private static final int TABLET_GREETING_SP = 54;
    private static final float LINE_HEIGHT = 1.02f;
    private static final int KITE_WIDTH_DP = 76;
    private static final int KITE_HEIGHT_DP = 122;
    private static final int KITE_NEEDS_DP = 520;
    private static final int PAGE_GAP_DP = 12;
    private static final float KITE_END = 0.09f;
    private static final float KITE_TOP = 0.13f;
    private static final int DATE_FLAGS =
            DateUtils.FORMAT_SHOW_WEEKDAY
                    | DateUtils.FORMAT_SHOW_DATE
                    | DateUtils.FORMAT_NO_YEAR;

    private final TextView mDate;
    private final TextView mGreeting;
    private final TextView mCredit;
    private final LinearLayout mWords;
    private final ImageView mKite;
    private final boolean mIsTablet;
    private int mRoom;
    private final HomepageStateListener mPictureListener =
            new HomepageStateListener() {
                @Override
                public void onBackgroundImageChanged(
                        Bitmap picture,
                        BackgroundImageInfo info,
                        boolean fromInitialization,
                        int oldType,
                        int newType) {
                    recolour();
                }

                @Override
                public void onBackgroundReset(int oldType) {
                    recolour();
                }
            };
    private final View.OnLayoutChangeListener mPageListener =
            (page, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
                int room = getParent() instanceof View ? roomOnPage((View) getParent()) : 0;
                if (room == mRoom) return;
                mRoom = room;
                post(this::fitPage);
            };
    private final ObjectAnimator mFlight;
    private RecyclerView mPage;
    private KiteWelcome mWelcome;

    public KiteHomeHeader(Context context, AttributeSet attrs) {
        super(context, attrs);
        boolean tablet = isTablet(context);
        mIsTablet = tablet;
        setPadding(dp(SIDE_DP), dp(tablet ? TABLET_TOP_DP : TOP_DP), dp(SIDE_DP), 0);
        setClipToPadding(false);

        mDate = words(14, 600);
        mCredit = words(12, 400);
        mCredit.setPadding(0, dp(6), 0, 0);

        mGreeting = new TextView(context);
        mGreeting.setTextSize(
                TypedValue.COMPLEX_UNIT_SP, tablet ? TABLET_GREETING_SP : GREETING_SP);
        mGreeting.setTypeface(context.getResources().getFont(R.font.kite_display));
        mGreeting.setIncludeFontPadding(false);
        mGreeting.setLineHeight(Math.round(mGreeting.getTextSize() * LINE_HEIGHT));
        mGreeting.setAccessibilityHeading(true);

        mWords = new LinearLayout(context);
        mWords.setOrientation(LinearLayout.VERTICAL);
        mWords.setGravity(tablet ? Gravity.CENTER_HORIZONTAL : Gravity.START);
        mWords.addView(mDate);
        mWords.addView(mGreeting);
        mWords.addView(mCredit);
        LayoutParams wordsPlace =
                new LayoutParams(
                        LayoutParams.WRAP_CONTENT,
                        LayoutParams.WRAP_CONTENT,
                        tablet
                                ? Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL
                                : Gravity.TOP | Gravity.START);
        wordsPlace.setMarginEnd(tablet ? 0 : dp(104));
        addView(mWords, wordsPlace);

        mKite = new ImageView(context);
        mKite.setImageResource(R.drawable.kite_flying);
        mKite.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        mKite.setPivotX(dp(KITE_WIDTH_DP) * 0.5f);
        mKite.setPivotY(dp(KITE_HEIGHT_DP) * 0.3f);
        mKite.setRotation(14f);
        LayoutParams kitePlace =
                new LayoutParams(
                        dp(KITE_WIDTH_DP), dp(KITE_HEIGHT_DP), Gravity.TOP | Gravity.END);
        kitePlace.setMarginEnd(dp(12));
        kitePlace.topMargin = -dp(14);
        addView(mKite, kitePlace);

        mFlight =
                ObjectAnimator.ofPropertyValuesHolder(
                        mKite,
                        PropertyValuesHolder.ofFloat(View.TRANSLATION_Y, 0f, -dp(12)),
                        PropertyValuesHolder.ofFloat(View.ROTATION, 14f, 5f));
        mFlight.setDuration(3500);
        mFlight.setRepeatCount(ValueAnimator.INFINITE);
        mFlight.setRepeatMode(ValueAnimator.REVERSE);
        mFlight.setInterpolator(new AccelerateDecelerateInterpolator());

        refresh();
    }

    private TextView words(int size, int weight) {
        TextView words = new TextView(getContext());
        words.setTextSize(TypedValue.COMPLEX_UNIT_SP, size);
        words.setIncludeFontPadding(false);
        letter(words, weight);
        return words;
    }

    static boolean isTablet(Context context) {
        return context.getResources().getConfiguration().smallestScreenWidthDp >= TABLET_WIDTH_DP;
    }

    static void letter(TextView words, int weight) {
        Typeface letters = KitePage.letters(words.getContext());
        words.setTypeface(Typeface.create(letters, weight, false));
    }

    static void takeFreeSpace(ViewGroup.LayoutParams params, float share, int below) {
        if (!(params instanceof LinearLayout.LayoutParams)) return;
        LinearLayout.LayoutParams place = (LinearLayout.LayoutParams) params;
        place.weight = share;
        place.bottomMargin = below;
    }

    static int roomOnPage(View content) {
        RecyclerView page = pageAround(content);
        if (page == null) return 0;
        return Math.max(0, page.getHeight() - page.getPaddingTop() - page.getPaddingBottom());
    }

    private static RecyclerView pageAround(View content) {
        ViewParent parent = content.getParent();
        while (parent instanceof View && !(parent instanceof RecyclerView)) {
            parent = parent.getParent();
        }
        return parent instanceof RecyclerView ? (RecyclerView) parent : null;
    }

    private void fitPage() {
        if (getParent() instanceof View) ((View) getParent()).requestLayout();
    }

    @Override
    public void setLayoutParams(ViewGroup.LayoutParams params) {
        takeFreeSpace(
                params,
                isTablet(getContext()) ? 1f : 0f,
                -dp(isTablet(getContext()) ? TABLET_CLOSER_DP : CLOSER_DP));
        super.setLayoutParams(params);
    }

    @Override
    protected void onLayout(boolean changed, int left, int top, int right, int bottom) {
        super.onLayout(changed, left, top, right, bottom);
        if (!mIsTablet || !(getParent() instanceof ViewGroup)) return;
        ViewGroup content = (ViewGroup) getParent();
        RecyclerView page = pageAround(content);
        if (page == null) return;
        moveIntoMiddle(content, page.getPaddingBottom());
        int card = page.getHeight() - page.getPaddingTop() - content.getPaddingTop();
        placeKite(card - dp(PAGE_GAP_DP), right - left);
    }

    private void moveIntoMiddle(ViewGroup content, int unusedBelow) {
        float lower = unusedBelow / 2f;
        mWords.setTranslationY(lower);
        for (int place = 0; place < content.getChildCount(); place++) {
            View part = content.getChildAt(place);
            if (part == this) continue;
            part.setTranslationY(part instanceof KiteBlockedLine ? unusedBelow : lower);
        }
    }

    private void placeKite(int card, int width) {
        int end = Math.round(width * KITE_END);
        int above = Math.max(0, Math.round(card * KITE_TOP));
        boolean mirrored = getLayoutDirection() == LAYOUT_DIRECTION_RTL;
        int start = mirrored ? end : width - end - mKite.getMeasuredWidth();
        mKite.layout(
                start,
                above,
                start + mKite.getMeasuredWidth(),
                above + mKite.getMeasuredHeight());
        mKite.setAlpha(width < dp(KITE_NEEDS_DP) ? 0f : 1f);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private static String greetingAt(int hour) {
        if (hour < 5) return "Good night";
        if (hour < 12) return "Good morning";
        return hour < 18 ? "Good afternoon" : "Good evening";
    }

    private void refresh() {
        long now = System.currentTimeMillis();
        mDate.setText(DateUtils.formatDateTime(getContext(), now, DATE_FLAGS));
        String greeting = greetingAt(Calendar.getInstance().get(Calendar.HOUR_OF_DAY));
        mGreeting.setText(mIsTablet ? greeting : greeting.replace(' ', '\n'));
        recolour();
    }

    private void recolour() {
        boolean picture = KiteDailyPhoto.isPictureShown();
        String photographer = KiteDailyPhoto.photographer();
        mCredit.setText(
                photographer == null
                        ? ""
                        : getResources().getString(R.string.kite_photo_by, photographer));
        mCredit.setVisibility(photographer == null ? GONE : VISIBLE);
        colour(mGreeting, picture, R.color.kite_home_text);
        colour(mDate, picture, R.color.kite_home_date);
        colour(mCredit, picture, R.color.kite_home_date);
    }

    static void colour(TextView words, boolean onPicture, int plainColour) {
        words.setTextColor(onPicture ? Color.WHITE : words.getContext().getColor(plainColour));
        float blur = 6 * words.getResources().getDisplayMetrics().density;
        words.setShadowLayer(onPicture ? blur : 0f, 0f, 0f, 0xB3070B1C);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(visibility);
        if (visibility == VISIBLE) {
            refresh();
            KiteDailyPhoto.refresh(getContext());
            if (ValueAnimator.areAnimatorsEnabled() && !mFlight.isStarted()) mFlight.start();
            if (mWelcome == null) {
                mWelcome = KiteWelcome.showIfNew(ContextUtils.activityFromContext(getContext()));
            }
        } else {
            mFlight.cancel();
        }
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        NtpCustomizationConfigManager.getInstance()
                .addListener(mPictureListener, getContext(), true);
        mPage = pageAround(this);
        if (mPage != null) mPage.addOnLayoutChangeListener(mPageListener);
    }

    @Override
    protected void onDetachedFromWindow() {
        if (mPage != null) mPage.removeOnLayoutChangeListener(mPageListener);
        mPage = null;
        NtpCustomizationConfigManager.getInstance().removeListener(mPictureListener);
        if (mWelcome != null) mWelcome.dismiss();
        mWelcome = null;
        mFlight.cancel();
        super.onDetachedFromWindow();
    }
}
