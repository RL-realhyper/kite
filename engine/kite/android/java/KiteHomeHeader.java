package org.chromium.chrome.browser.ntp;

import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.text.format.DateUtils;
import android.util.AttributeSet;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.chromium.base.ContextUtils;
import org.chromium.chrome.R;
import org.chromium.chrome.browser.ntp_customization.NtpCustomizationConfigManager;
import org.chromium.chrome.browser.ntp_customization.NtpCustomizationConfigManager.HomepageStateListener;
import org.chromium.chrome.browser.ntp_customization.theme.upload_image.BackgroundImageInfo;

import java.util.Calendar;

public class KiteHomeHeader extends FrameLayout {
    private static final int TABLET_WIDTH_DP = 600;
    private static final int DATE_FLAGS =
            DateUtils.FORMAT_SHOW_WEEKDAY
                    | DateUtils.FORMAT_SHOW_DATE
                    | DateUtils.FORMAT_NO_YEAR;

    private final TextView mDate;
    private final TextView mGreeting;
    private final TextView mCredit;
    private final boolean mIsTablet;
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
    private final ObjectAnimator mFlight;
    private KiteWelcome mWelcome;

    public KiteHomeHeader(Context context, AttributeSet attrs) {
        super(context, attrs);
        boolean tablet =
                context.getResources().getConfiguration().smallestScreenWidthDp >= TABLET_WIDTH_DP;
        mIsTablet = tablet;
        int side = dp(22);
        setPadding(side, dp(tablet ? 72 : 36), side, dp(tablet ? 36 : 28));
        setClipToPadding(false);

        mDate = new TextView(context);
        mDate.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);

        mGreeting = new TextView(context);
        mGreeting.setTextSize(TypedValue.COMPLEX_UNIT_SP, tablet ? 54 : 46);
        mGreeting.setTypeface(context.getResources().getFont(R.font.kite_display));
        mGreeting.setLineSpacing(0f, 0.86f);
        mGreeting.setAccessibilityHeading(true);

        mCredit = new TextView(context);
        mCredit.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        mCredit.setPadding(0, dp(6), 0, 0);

        LinearLayout words = new LinearLayout(context);
        words.setOrientation(LinearLayout.VERTICAL);
        words.setGravity(tablet ? Gravity.CENTER_HORIZONTAL : Gravity.START);
        words.addView(mDate);
        words.addView(mGreeting);
        words.addView(mCredit);
        LayoutParams wordsParams =
                new LayoutParams(
                        LayoutParams.WRAP_CONTENT,
                        LayoutParams.WRAP_CONTENT,
                        tablet ? Gravity.CENTER : Gravity.START | Gravity.CENTER_VERTICAL);
        wordsParams.setMarginEnd(tablet ? 0 : dp(104));
        addView(words, wordsParams);

        ImageView kite = new ImageView(context);
        kite.setImageResource(R.drawable.kite_flying);
        kite.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        LayoutParams kiteParams =
                new LayoutParams(dp(76), dp(122), Gravity.END | Gravity.CENTER_VERTICAL);
        kiteParams.setMarginEnd(dp(tablet ? 48 : 8));
        addView(kite, kiteParams);

        mFlight =
                ObjectAnimator.ofPropertyValuesHolder(
                        kite,
                        PropertyValuesHolder.ofFloat(View.TRANSLATION_Y, -dp(4), dp(5)),
                        PropertyValuesHolder.ofFloat(View.ROTATION, 4f, 11f));
        mFlight.setDuration(3200);
        mFlight.setRepeatCount(ValueAnimator.INFINITE);
        mFlight.setRepeatMode(ValueAnimator.REVERSE);
        mFlight.setInterpolator(new AccelerateDecelerateInterpolator());
        kite.setRotation(8f);

        refresh();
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
    }

    @Override
    protected void onDetachedFromWindow() {
        NtpCustomizationConfigManager.getInstance().removeListener(mPictureListener);
        if (mWelcome != null) mWelcome.dismiss();
        mWelcome = null;
        mFlight.cancel();
        super.onDetachedFromWindow();
    }
}
