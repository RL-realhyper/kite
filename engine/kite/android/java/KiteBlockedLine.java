package org.chromium.chrome.browser.ntp;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.TextView;

import org.chromium.chrome.R;
import org.chromium.chrome.browser.kite.KiteShield;
import org.chromium.chrome.browser.profiles.ProfileManager;

import java.text.NumberFormat;

public class KiteBlockedLine extends FrameLayout {
    private static final int SIDE_DP = 22;
    private static final int ABOVE_DP = 8;
    private static final int BELOW_DP = 26;
    private static final int TABLET_BELOW_DP = 30;
    private static final int SHIELD_DP = 18;

    private final TextView mWords;

    public KiteBlockedLine(Context context, AttributeSet attrs) {
        super(context, attrs);
        int below = KiteHomeHeader.isTablet(context) ? TABLET_BELOW_DP : BELOW_DP;
        setPadding(dp(SIDE_DP), dp(ABOVE_DP), dp(SIDE_DP), dp(below));

        mWords = new TextView(context);
        mWords.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        mWords.setGravity(Gravity.CENTER_VERTICAL);
        mWords.setCompoundDrawablePadding(dp(8));
        KiteHomeHeader.letter(mWords, 400);
        Drawable shield = context.getDrawable(R.drawable.kite_shield);
        if (shield != null) {
            shield.setBounds(0, 0, dp(SHIELD_DP), dp(SHIELD_DP));
            mWords.setCompoundDrawablesRelative(shield, null, null, null);
        }
        addView(
                mWords,
                new LayoutParams(
                        LayoutParams.WRAP_CONTENT,
                        LayoutParams.WRAP_CONTENT,
                        Gravity.BOTTOM | Gravity.START));
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void setLayoutParams(ViewGroup.LayoutParams params) {
        KiteHomeHeader.takeFreeSpace(params, 1f, 0);
        super.setLayoutParams(params);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(visibility);
        if (visibility != VISIBLE || !ProfileManager.isInitialized()) return;
        long blocked = KiteShield.blockedThisWeek(ProfileManager.getLastUsedRegularProfile());
        int amount = (int) Math.min(blocked, Integer.MAX_VALUE);
        mWords.setText(
                getResources()
                        .getQuantityString(
                                R.plurals.kite_blocked,
                                amount,
                                NumberFormat.getIntegerInstance().format(blocked)));
        boolean picture = KiteDailyPhoto.isPictureShown();
        KiteHomeHeader.colour(mWords, picture, R.color.kite_home_date);
        mWords.setCompoundDrawableTintList(
                ColorStateList.valueOf(
                        picture ? Color.WHITE : getContext().getColor(R.color.kite_home_letter)));
    }
}
