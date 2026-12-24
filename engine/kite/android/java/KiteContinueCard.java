package org.chromium.chrome.browser.ntp;

import android.app.Activity;
import android.content.Context;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.util.AttributeSet;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.chromium.base.ContextUtils;
import org.chromium.chrome.R;
import org.chromium.chrome.browser.app.ChromeActivity;
import org.chromium.chrome.browser.tab.Tab;
import org.chromium.chrome.browser.tab.TabSelectionType;
import org.chromium.chrome.browser.tabmodel.TabModel;
import org.chromium.chrome.browser.tabmodel.TabModelSelector;
import org.chromium.chrome.browser.tabmodel.TabModelUtils;
import org.chromium.components.embedder_support.util.UrlUtilities;

public class KiteContinueCard extends FrameLayout {
    private static final int CORNER_DP = 24;
    private static final int PICTURE_DP = 64;

    private final LinearLayout mCard;
    private final TextView mLetter;
    private final TextView mTitle;
    private final TextView mPlace;

    public KiteContinueCard(Context context, AttributeSet attrs) {
        super(context, attrs);
        mLetter = words(24, R.color.kite_welcome_on_accent, 600);
        mLetter.setGravity(Gravity.CENTER);
        mLetter.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        GradientDrawable picture =
                new GradientDrawable(
                        GradientDrawable.Orientation.TL_BR,
                        new int[] {
                            context.getColor(R.color.kite_welcome_accent),
                            context.getColor(R.color.kite_continue_picture)
                        });
        picture.setCornerRadius(dp(16));
        mLetter.setBackground(picture);

        mTitle = words(15, R.color.kite_home_text, 700);
        mPlace = words(13, R.color.kite_home_date, 400);
        mPlace.setPadding(0, dp(3), 0, 0);
        LinearLayout both = new LinearLayout(context);
        both.setOrientation(LinearLayout.VERTICAL);
        both.addView(mTitle);
        both.addView(mPlace);

        mCard = new LinearLayout(context);
        mCard.setGravity(Gravity.CENTER_VERTICAL);
        mCard.setPadding(dp(12), dp(12), dp(16), dp(12));
        KiteGlass.dress(mCard, CORNER_DP, this::recolour);
        mCard.addView(mLetter, new LinearLayout.LayoutParams(dp(PICTURE_DP), dp(PICTURE_DP)));
        LinearLayout.LayoutParams textPlace =
                new LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f);
        textPlace.setMarginStart(dp(14));
        mCard.addView(both, textPlace);

        LayoutParams cardPlace =
                new LayoutParams(
                        LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        cardPlace.setMargins(dp(22), 0, dp(22), dp(8));
        addView(mCard, cardPlace);
        mCard.setVisibility(GONE);
        if (KiteHomeHeader.isTablet(context)) setVisibility(GONE);
        recolour();
    }

    private TextView words(int size, int colour, int weight) {
        TextView text = new TextView(getContext());
        text.setTextSize(TypedValue.COMPLEX_UNIT_SP, size);
        text.setTextColor(getContext().getColor(colour));
        KiteHomeHeader.letter(text, weight);
        text.setSingleLine(true);
        text.setEllipsize(TextUtils.TruncateAt.END);
        return text;
    }

    private void recolour() {
        boolean picture = KiteDailyPhoto.isPictureShown();
        KiteHomeHeader.colour(mTitle, picture, R.color.kite_home_text);
        KiteHomeHeader.colour(mPlace, picture, R.color.kite_home_date);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(visibility);
        if (visibility != VISIBLE || KiteHomeHeader.isTablet(getContext())) return;
        Activity activity = ContextUtils.activityFromContext(getContext());
        if (!(activity instanceof ChromeActivity)) return;
        TabModelSelector tabs = ((ChromeActivity) activity).getTabModelSelectorSupplier().get();
        if (tabs != null) TabModelUtils.runOnTabStateInitialized(tabs, this::showLastPage);
    }

    private void showLastPage(TabModelSelector tabs) {
        Tab last = lastPage(tabs.getModel(false));
        mCard.setVisibility(last == null ? GONE : VISIBLE);
        if (last == null) return;
        String site = last.getUrl().getHost().replaceFirst("^www\\.", "");
        mLetter.setText(site.isEmpty() ? "" : site.substring(0, 1).toUpperCase());
        mTitle.setText(last.getTitle());
        mPlace.setText(getResources().getString(R.string.kite_continue, site));
        int id = last.getId();
        mCard.setOnClickListener(
                view -> TabModelUtils.selectTabById(tabs, id, TabSelectionType.FROM_USER));
    }

    private static Tab lastPage(TabModel tabs) {
        Tab last = null;
        for (Tab tab : tabs) {
            if (tab.isClosing() || TextUtils.isEmpty(tab.getTitle())) continue;
            if (!UrlUtilities.isHttpOrHttps(tab.getUrl())) continue;
            if (last == null || tab.getTimestampMillis() > last.getTimestampMillis()) last = tab;
        }
        return last;
    }
}
