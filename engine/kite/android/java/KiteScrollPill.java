package org.chromium.chrome.browser.kite;

import android.app.Activity;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.PathInterpolator;
import android.widget.TextView;

import androidx.annotation.ColorInt;
import androidx.coordinatorlayout.widget.CoordinatorLayout;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.R;
import org.chromium.chrome.browser.ActivityTabProvider;
import org.chromium.chrome.browser.browser_controls.BrowserControlsStateProvider;
import org.chromium.chrome.browser.browser_controls.BrowserControlsStateProvider.ControlsPosition;
import org.chromium.chrome.browser.browser_controls.BrowserControlsVisibilityManager;
import org.chromium.chrome.browser.fullscreen.FullscreenManager;
import org.chromium.chrome.browser.tab.Tab;
import org.chromium.ui.base.DeviceFormFactor;
import org.chromium.ui.util.KitePage;
import org.chromium.url.GURL;

@NullMarked
public final class KiteScrollPill implements BrowserControlsStateProvider.Observer {
    private static final int HEIGHT_DP = 30;
    private static final int SIDE_DP = 14;
    private static final int EDGE_DP = 14;
    private static final int UNDER_STATUS_DP = 2;
    private static final int LOCK_DP = 13;
    private static final int GAP_DP = 5;
    private static final int SHADOW_DP = 4;
    private static final int WIDEST_DP = 240;
    private static final float TEXT_SP = 12.5f;
    private static final int TEXT_WEIGHT = 600;
    private static final int GLASS_ALPHA = 0xF0;
    private static final float APPEARS_AT = 0.98f;
    private static final float SMALL = 0.86f;
    private static final int MOVE_MS = 280;
    private static final PathInterpolator MOVE = new PathInterpolator(0.2f, 0.9f, 0.25f, 1f);

    private final Activity mActivity;
    private final CoordinatorLayout mWindow;
    private final BrowserControlsVisibilityManager mBars;
    private final ActivityTabProvider mTabs;
    private final FullscreenManager mFullscreen;
    private final TextView mPill;
    private final int[] mPlace = new int[2];
    private boolean mIsShown;

    public static void start(
            Activity activity,
            BrowserControlsVisibilityManager bars,
            ActivityTabProvider tabs,
            FullscreenManager fullscreen) {
        View window = activity.findViewById(R.id.coordinator);
        if (!(window instanceof CoordinatorLayout)) return;
        if (DeviceFormFactor.isNonMultiDisplayContextOnTablet(activity)) return;
        bars.addObserver(
                new KiteScrollPill(activity, (CoordinatorLayout) window, bars, tabs, fullscreen));
    }

    private KiteScrollPill(
            Activity activity,
            CoordinatorLayout window,
            BrowserControlsVisibilityManager bars,
            ActivityTabProvider tabs,
            FullscreenManager fullscreen) {
        mActivity = activity;
        mWindow = window;
        mBars = bars;
        mTabs = tabs;
        mFullscreen = fullscreen;
        mPill = newPill();
        View page = window.findViewById(R.id.compositor_view_holder);
        int above = page == null ? window.getChildCount() : window.indexOfChild(page) + 1;
        window.addView(
                mPill,
                above,
                new CoordinatorLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, dp(HEIGHT_DP)));
    }

    private TextView newPill() {
        @ColorInt int text = KitePage.text(mActivity);
        TextView pill = new TextView(mActivity);
        pill.setGravity(Gravity.CENTER);
        pill.setSingleLine(true);
        pill.setMaxWidth(dp(WIDEST_DP));
        pill.setPadding(dp(SIDE_DP), 0, dp(SIDE_DP), 0);
        pill.setTextColor(text);
        pill.setTextSize(TypedValue.COMPLEX_UNIT_SP, TEXT_SP);
        pill.setTypeface(Typeface.create(KitePage.letters(mActivity), TEXT_WEIGHT, false));
        pill.setCompoundDrawablePadding(dp(GAP_DP));
        pill.setBackground(glass());
        pill.setElevation(dp(SHADOW_DP));
        pill.setOnClickListener(
                view -> mBars.getBrowserVisibilityDelegate().showControlsTransient());
        pill.setVisibility(View.GONE);
        pill.setAlpha(0f);
        pill.setScaleX(SMALL);
        pill.setScaleY(SMALL);
        return pill;
    }

    private GradientDrawable glass() {
        GradientDrawable glass = new GradientDrawable();
        glass.setColor((KitePage.card(mActivity) & 0x00FFFFFF) | (GLASS_ALPHA << 24));
        glass.setCornerRadius(dp(HEIGHT_DP) / 2f);
        glass.setStroke(Math.max(1, dp(1)), KitePage.line(mActivity));
        return glass;
    }

    @Override
    public void onControlsOffsetChanged(
            int topOffset,
            int topControlsMinHeightOffset,
            boolean topControlsMinHeightChanged,
            int bottomOffset,
            int bottomControlsMinHeightOffset,
            boolean bottomControlsMinHeightChanged,
            boolean requestNewFrame,
            boolean isVisibilityForced) {
        update();
    }

    @Override
    public void onControlsPositionChanged(@ControlsPosition int controlsPosition) {
        update();
    }

    private boolean isAtTop() {
        return mBars.getControlsPosition() == ControlsPosition.TOP;
    }

    private void update() {
        float hidden =
                isAtTop() ? mBars.getTopControlHiddenRatio() : mBars.getBottomControlHiddenRatio();
        Tab tab = mTabs.get();
        boolean wanted = hidden >= APPEARS_AT && tab != null && isWebPage(tab);
        if (wanted == mIsShown) return;
        mIsShown = wanted;
        if (wanted && tab != null) {
            write(tab.getUrl());
            place();
            mPill.setVisibility(View.VISIBLE);
        }
        mPill.animate()
                .alpha(wanted ? 1f : 0f)
                .scaleX(wanted ? 1f : SMALL)
                .scaleY(wanted ? 1f : SMALL)
                .setDuration(MOVE_MS)
                .setInterpolator(MOVE)
                .withEndAction(this::leaveWhenGone);
    }

    private void leaveWhenGone() {
        if (!mIsShown) mPill.setVisibility(View.GONE);
    }

    private boolean isWebPage(Tab tab) {
        return !tab.isNativePage()
                && !mFullscreen.getPersistentFullscreenMode()
                && !tab.getUrl().getHost().isEmpty()
                && !insets().isVisible(WindowInsetsCompat.Type.ime());
    }

    private void write(GURL url) {
        String host = url.getHost();
        if (host.startsWith("www.")) host = host.substring(4);
        mPill.setText(host);
        mPill.setContentDescription(mActivity.getString(R.string.kite_show_bar, host));
        mPill.setCompoundDrawablesRelative(
                url.getScheme().equals("https") ? lock() : null, null, null, null);
    }

    private @Nullable Drawable lock() {
        Drawable lock = mActivity.getDrawable(R.drawable.kite_lock);
        if (lock == null) return null;
        lock.mutate().setTint(KitePage.quietText(mActivity));
        lock.setBounds(0, 0, dp(LOCK_DP), dp(LOCK_DP));
        return lock;
    }

    private WindowInsetsCompat insets() {
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(mWindow);
        return insets == null ? WindowInsetsCompat.CONSUMED : insets;
    }

    private void place() {
        Insets bars = insets().getInsets(WindowInsetsCompat.Type.systemBars());
        mWindow.getLocationInWindow(mPlace);
        int above = mPlace[1];
        int below = mWindow.getRootView().getHeight() - above - mWindow.getHeight();
        CoordinatorLayout.LayoutParams place =
                (CoordinatorLayout.LayoutParams) mPill.getLayoutParams();
        place.gravity = Gravity.CENTER_HORIZONTAL | (isAtTop() ? Gravity.TOP : Gravity.BOTTOM);
        place.topMargin = Math.max(0, bars.top - above) + dp(UNDER_STATUS_DP);
        place.bottomMargin = Math.max(0, bars.bottom - below) + dp(EDGE_DP);
        mPill.setLayoutParams(place);
    }

    private int dp(float dp) {
        return KitePage.dp(mActivity, dp);
    }
}
