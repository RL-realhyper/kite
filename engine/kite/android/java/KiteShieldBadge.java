package org.chromium.chrome.browser.omnibox;

import android.content.Context;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.InsetDrawable;
import android.graphics.drawable.RippleDrawable;
import android.text.TextUtils;
import android.util.AttributeSet;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewTreeObserver;
import android.widget.TextView;

import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.tab.Tab;

import java.util.Collections;
import java.util.Set;
import java.util.WeakHashMap;

@NullMarked
public class KiteShieldBadge extends TextView
        implements ViewTreeObserver.OnGlobalFocusChangeListener {
    public interface Source {
        int blockedOn(Tab tab);

        String containerOf(Tab tab);

        int containerColor(Tab tab);

        String describe(String container, int blocked);

        void openMenu(View badge);
    }

    private static final int MOST_SHOWN = 999;
    private static final int CHIP_DP = 36;
    private static final int SIDE_DP = 4;
    private static final int TEXT_SIDE_DP = 11;
    private static final int LIGHT = 0xFFF5F7FF;
    private static final Set<KiteShieldBadge> sBadges =
            Collections.newSetFromMap(new WeakHashMap<>());
    private static @Nullable Source sSource;

    private final LocationBarDataProvider.Observer mPageObserver =
            new LocationBarDataProvider.Observer() {
                @Override
                public void onTabChanged(@Nullable Tab previousTab) {
                    refresh();
                }

                @Override
                public void onUrlChanged(boolean isTabChanging) {
                    refresh();
                }

                @Override
                public void onPrimaryColorChanged() {
                    paint();
                }
            };
    private @Nullable LocationBarDataProvider mPage;
    private int mRing;

    public KiteShieldBadge(Context context, AttributeSet attrs) {
        super(context, attrs);
        setGravity(Gravity.CENTER);
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        setTypeface(Typeface.create(getTypeface(), 700, false));
        setFontFeatureSettings("tnum");
        setIncludeFontPadding(false);
        setMinWidth(dp(44));
        setMaxWidth(dp(150));
        setSingleLine(true);
        setEllipsize(TextUtils.TruncateAt.END);
        setVisibility(GONE);
        setOnClickListener(
                view -> {
                    if (sSource != null) sSource.openMenu(view);
                });
        paint();
    }

    public static void setSource(Source source) {
        sSource = source;
        refreshAll();
    }

    public static void refreshAll() {
        for (KiteShieldBadge badge : sBadges) badge.refresh();
    }

    void follow(LocationBarDataProvider page) {
        if (mPage != null) mPage.removeObserver(mPageObserver);
        mPage = page;
        page.addObserver(mPageObserver);
        paint();
        refresh();
    }

    void stopFollowing() {
        if (mPage != null) mPage.removeObserver(mPageObserver);
        mPage = null;
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        sBadges.add(this);
        getViewTreeObserver().addOnGlobalFocusChangeListener(this);
        refresh();
    }

    @Override
    protected void onDetachedFromWindow() {
        getViewTreeObserver().removeOnGlobalFocusChangeListener(this);
        sBadges.remove(this);
        super.onDetachedFromWindow();
    }

    @Override
    public void onGlobalFocusChanged(@Nullable View before, @Nullable View now) {
        if (before instanceof UrlBar || now instanceof UrlBar) refresh();
    }

    private void refresh() {
        Tab tab = mPage == null ? null : mPage.getTab();
        Source source = sSource;
        boolean typing = getRootView().findFocus() instanceof UrlBar;
        if (tab == null || source == null || typing) {
            show(false);
            return;
        }
        int blocked = source.blockedOn(tab);
        String container = source.containerOf(tab);
        String text = label(container, blocked);
        if (!text.isEmpty() && !text.contentEquals(getText())) {
            setText(text);
            setContentDescription(source.describe(container, blocked));
        }
        int ring = container.isEmpty() ? 0 : source.containerColor(tab);
        if (ring != mRing) {
            mRing = ring;
            paint();
        }
        show(!text.isEmpty());
    }

    private void show(boolean shown) {
        int visibility = shown ? VISIBLE : GONE;
        if (getVisibility() != visibility) setVisibility(visibility);
    }

    private static String label(String container, int blocked) {
        String count =
                blocked == 0 ? "" : blocked > MOST_SHOWN ? MOST_SHOWN + "+" : String.valueOf(blocked);
        if (container.isEmpty()) return count;
        return count.isEmpty() ? container : count + "  " + container;
    }

    private void paint() {
        boolean night =
                (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                        == Configuration.UI_MODE_NIGHT_YES;
        boolean onDark = night || (mPage != null && mPage.isIncognitoBranded());
        setTextColor(onDark ? LIGHT : 0xFF1D4FD8);
        GradientDrawable pill = new GradientDrawable();
        pill.setColor(onDark ? 0x336FB1FF : 0x212F6BFF);
        pill.setCornerRadius(dp(CHIP_DP) / 2f);
        if (mRing != 0) pill.setStroke(dp(2), mRing);
        int side = dp(SIDE_DP);
        int above = Math.max(0, (getHeight() - dp(CHIP_DP)) / 2);
        setBackground(
                new RippleDrawable(
                        ColorStateList.valueOf(onDark ? 0x40F5F7FF : 0x332F6BFF),
                        new InsetDrawable(pill, side, above, side, above),
                        null));
        setPadding(side + dp(TEXT_SIDE_DP), 0, side + dp(TEXT_SIDE_DP), 0);
    }

    @Override
    protected void onSizeChanged(int width, int height, int oldWidth, int oldHeight) {
        super.onSizeChanged(width, height, oldWidth, oldHeight);
        if (height != oldHeight) paint();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
