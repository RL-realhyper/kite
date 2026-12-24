package org.chromium.chrome.browser.hub;

import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.chromium.base.DeviceInfo;
import org.chromium.chrome.browser.ui.actions.button.DisplayButtonData;
import org.chromium.chrome.browser.ui.actions.button.FullButtonData;
import org.chromium.ui.base.DeviceFormFactor;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class KiteTabsBar {
    private static final String STANDARD = "standard ";
    private static final int GAP_DP = 12;
    private static final int SIDE_DP = 16;
    private static final Pattern NUMBER = Pattern.compile("[\\p{Nd}.,]*\\p{Nd}");

    private KiteTabsBar() {}

    static boolean isPhone(Context context) {
        return !DeviceInfo.isXr() && !DeviceFormFactor.isNonMultiDisplayContextOnTablet(context);
    }

    static void placeSwitch(View bar, View paneSwitch, int height) {
        View end = bar.findViewById(R.id.menu_button_container);
        if (!isPhone(paneSwitch.getContext()) || !(end instanceof LinearLayout row)) {
            if (paneSwitch.getLayoutParams() instanceof FrameLayout.LayoutParams place) {
                place.gravity = Gravity.CENTER;
                place.height = height;
                paneSwitch.setLayoutParams(place);
            }
            return;
        }
        paneSwitch.setVisibility(View.GONE);
        if (row.findViewById(R.id.kite_tabs_switch) != null) return;
        LinearLayout.LayoutParams place =
                new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        place.gravity = Gravity.CENTER_VERTICAL;
        place.setMarginEnd(
                Math.round(SIDE_DP * row.getResources().getDisplayMetrics().density));
        KiteTabsSwitch sides = new KiteTabsSwitch(row.getContext());
        sides.setId(R.id.kite_tabs_switch);
        row.addView(sides, 0, place);
        row.addOnLayoutChangeListener(
                (view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) ->
                        view.post(() -> fitTitle(bar, view)));
    }

    private static void fitTitle(View bar, View end) {
        TextView title = bar.findViewById(R.id.kite_tabs_title);
        View start = bar.findViewById(R.id.margin_spacer);
        if (title == null || start == null) return;
        float density = bar.getResources().getDisplayMetrics().density;
        int room =
                bar.getWidth() - end.getWidth() - start.getWidth() - Math.round(GAP_DP * density);
        ViewGroup.LayoutParams place = title.getLayoutParams();
        if (room <= 0 || place.width == room) return;
        place.width = room;
        title.setLayoutParams(place);
    }

    static String count(DisplayButtonData side, Context context) {
        Matcher number = NUMBER.matcher(side.resolveContentDescription(context));
        return number.find() ? number.group() : "0";
    }

    static void showTitle(View bar, List<FullButtonData> panes, int index) {
        KiteTabsSwitch sides = bar.findViewById(R.id.kite_tabs_switch);
        if (sides != null) sides.show(panes, index);
        TextView title = bar.findViewById(R.id.kite_tabs_title);
        if (title == null) return;
        if (!isPhone(bar.getContext()) || panes == null || index < 0 || index >= panes.size()) {
            title.setVisibility(View.GONE);
            return;
        }
        CharSequence name = panes.get(index).resolveContentDescription(bar.getContext());
        title.setText(name == null ? "" : name.toString().replace(STANDARD, ""));
        title.setVisibility(View.VISIBLE);
    }

    static void colourTitle(View bar, int colour) {
        TextView title = bar.findViewById(R.id.kite_tabs_title);
        if (title != null) title.setTextColor(colour);
    }
}
