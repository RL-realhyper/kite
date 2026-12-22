package org.chromium.chrome.browser.ntp;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.TextView;

import org.chromium.chrome.R;
import org.chromium.chrome.browser.kite.KiteShield;
import org.chromium.chrome.browser.profiles.ProfileManager;

import java.text.NumberFormat;

public class KiteBlockedLine extends TextView {
    public KiteBlockedLine(Context context, AttributeSet attrs) {
        super(context, attrs);
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        setGravity(Gravity.CENTER_VERTICAL);
        setPadding(dp(26), dp(8), dp(26), dp(24));
        setCompoundDrawablePadding(dp(8));
        Drawable shield = context.getDrawable(R.drawable.kite_shield);
        if (shield != null) {
            shield.setBounds(0, 0, dp(18), dp(18));
            setCompoundDrawablesRelative(shield, null, null, null);
            setCompoundDrawableTintList(
                    ColorStateList.valueOf(context.getColor(R.color.kite_welcome_accent)));
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(visibility);
        if (visibility != VISIBLE || !ProfileManager.isInitialized()) return;
        long blocked = KiteShield.blockedThisWeek(ProfileManager.getLastUsedRegularProfile());
        int amount = (int) Math.min(blocked, Integer.MAX_VALUE);
        setText(
                amount == 0
                        ? ""
                        : getResources()
                                .getQuantityString(
                                        R.plurals.kite_blocked,
                                        amount,
                                        NumberFormat.getIntegerInstance().format(blocked)));
        setAlpha(amount == 0 ? 0f : 1f);
        KiteHomeHeader.colour(this, KiteDailyPhoto.isPictureShown(), R.color.kite_home_date);
    }
}
