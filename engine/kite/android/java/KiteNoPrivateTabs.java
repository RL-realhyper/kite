package org.chromium.chrome.browser.tasks.tab_management;

import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.graphics.ColorUtils;

import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.toolbar.top.KiteTabsLook;
import org.chromium.chrome.tab_ui.R;
import org.chromium.ui.util.KitePage;

@NullMarked
final class KiteNoPrivateTabs extends LinearLayout {
    private static final int TOP_DP = 84;
    private static final int SIDE_DP = 26;
    private static final int CIRCLE_DP = 84;
    private static final int ICON_DP = 38;
    private static final int GAP_DP = 8;
    private static final int UNDER_CIRCLE_DP = 18;
    private static final int TITLE_SP = 28;
    private static final int TEXT_SP = 15;
    private static final int TEXT_WIDTH_DP = 300;
    private static final int QUIET_ALPHA = 0xC4;

    private KiteNoPrivateTabs(Context context) {
        super(context);
        setOrientation(VERTICAL);
        setGravity(Gravity.CENTER_HORIZONTAL);
        setPadding(dp(SIDE_DP), dp(TOP_DP), dp(SIDE_DP), 0);
        int colour = KiteTabsLook.text(context, true);

        ImageView icon = new ImageView(context);
        icon.setImageDrawable(KiteTabsLook.icon(context, true, colour));
        icon.setBackground(KiteTabsLook.glass(context, true, CIRCLE_DP / 2f));
        int inside = dp((CIRCLE_DP - ICON_DP) / 2);
        icon.setPadding(inside, inside, inside, inside);
        icon.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        LayoutParams circle = new LayoutParams(dp(CIRCLE_DP), dp(CIRCLE_DP));
        circle.bottomMargin = dp(UNDER_CIRCLE_DP);
        addView(icon, circle);

        addText("Nothing here yet", TITLE_SP, colour)
                .setTypeface(KitePage.titleLetters(context));
        addText(
                "Pages you open in private tabs aren\u2019t kept in your history.",
                TEXT_SP,
                ColorUtils.setAlphaComponent(colour, QUIET_ALPHA));
    }

    private TextView addText(String words, int size, int colour) {
        TextView text = new TextView(getContext());
        text.setTextAppearance(R.style.TextAppearance_TextLarge_Primary);
        text.setText(words);
        text.setTextSize(size);
        text.setTextColor(colour);
        text.setGravity(Gravity.CENTER);
        text.setMaxWidth(dp(TEXT_WIDTH_DP));
        LayoutParams place =
                new LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        place.bottomMargin = dp(GAP_DP);
        addView(text, place);
        return text;
    }

    private int dp(int size) {
        return Math.round(size * getResources().getDisplayMetrics().density);
    }

    static void update(ViewGroup side, int tabs) {
        View shown = find(side);
        if (tabs > 0) {
            if (shown != null) side.removeView(shown);
            return;
        }
        if (shown != null) return;
        side.addView(
                new KiteNoPrivateTabs(side.getContext()),
                new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    private static @Nullable View find(ViewGroup side) {
        for (int place = 0; place < side.getChildCount(); place++) {
            if (side.getChildAt(place) instanceof KiteNoPrivateTabs) return side.getChildAt(place);
        }
        return null;
    }
}
