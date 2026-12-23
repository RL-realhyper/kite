package org.chromium.chrome.browser.hub;

import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.chromium.base.DeviceInfo;
import org.chromium.chrome.browser.ui.actions.button.FullButtonData;
import org.chromium.ui.base.DeviceFormFactor;

import java.util.List;

final class KiteTabsBar {
    private static final String STANDARD = "standard ";
    private static final int GAP_DP = 12;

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
        LinearLayout.LayoutParams place =
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, height);
        place.gravity = Gravity.CENTER_VERTICAL;
        if (paneSwitch.getParent() == row) {
            paneSwitch.setLayoutParams(place);
            return;
        }
        if (paneSwitch.getParent() instanceof ViewGroup before) before.removeView(paneSwitch);
        row.addView(paneSwitch, 0, place);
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

    static void showTitle(View bar, List<FullButtonData> panes, int index) {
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
