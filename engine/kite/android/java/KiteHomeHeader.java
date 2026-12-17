package org.chromium.chrome.browser.ntp;

import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.ValueAnimator;
import android.content.Context;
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

import java.util.Calendar;

public class KiteHomeHeader extends FrameLayout {
    private static final int TABLET_WIDTH_DP = 600;
    private static final int DATE_FLAGS =
            DateUtils.FORMAT_SHOW_WEEKDAY
                    | DateUtils.FORMAT_SHOW_DATE
                    | DateUtils.FORMAT_NO_YEAR;

    private final TextView mDate;
    private final TextView mGreeting;
    private final ObjectAnimator mFlight;
    private KiteWelcome mWelcome;

    public KiteHomeHeader(Context context, AttributeSet attrs) {
        super(context, attrs);
        boolean tablet =
                context.getResources().getConfiguration().smallestScreenWidthDp >= TABLET_WIDTH_DP;
        int side = dp(26);
        setPadding(side, dp(tablet ? 72 : 36), side, dp(tablet ? 36 : 28));
        setClipToPadding(false);

        mDate = new TextView(context);
        mDate.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        mDate.setTextColor(context.getColor(R.color.kite_home_date));

        mGreeting = new TextView(context);
        mGreeting.setTextSize(TypedValue.COMPLEX_UNIT_SP, tablet ? 54 : 46);
        mGreeting.setTypeface(context.getResources().getFont(R.font.kite_display));
        mGreeting.setTextColor(context.getColor(R.color.kite_home_text));
        mGreeting.setLineSpacing(0f, 0.92f);
        mGreeting.setAccessibilityHeading(true);

        LinearLayout words = new LinearLayout(context);
        words.setOrientation(LinearLayout.VERTICAL);
        words.setGravity(tablet ? Gravity.CENTER_HORIZONTAL : Gravity.START);
        words.addView(mDate);
        words.addView(mGreeting);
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
        mGreeting.setText(greetingAt(Calendar.getInstance().get(Calendar.HOUR_OF_DAY)));
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(visibility);
        if (visibility == VISIBLE) {
            refresh();
            if (ValueAnimator.areAnimatorsEnabled() && !mFlight.isStarted()) mFlight.start();
            if (mWelcome == null) {
                mWelcome = KiteWelcome.showIfNew(ContextUtils.activityFromContext(getContext()));
            }
        } else {
            mFlight.cancel();
        }
    }

    @Override
    protected void onDetachedFromWindow() {
        if (mWelcome != null) mWelcome.dismiss();
        mWelcome = null;
        mFlight.cancel();
        super.onDetachedFromWindow();
    }
}
