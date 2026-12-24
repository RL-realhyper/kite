package org.chromium.chrome.browser.hub;

import android.content.Context;

import org.chromium.chrome.browser.toolbar.top.KiteSwitch;
import org.chromium.chrome.browser.ui.actions.button.FullButtonData;

import java.util.List;

final class KiteTabsSwitch extends KiteSwitch {
    private static final int HEIGHT_DP = 48;

    private List<FullButtonData> mPanes;

    KiteTabsSwitch(Context context) {
        super(context, HEIGHT_DP);
        setOnPress(side -> mPanes.get(side).onPress(side(side)));
    }

    void show(List<FullButtonData> panes, int open) {
        if (panes == null || panes.size() != SIDES || open < 0 || open >= SIDES) {
            setVisibility(GONE);
            return;
        }
        mPanes = panes;
        String[] counts = new String[SIDES];
        CharSequence[] names = new CharSequence[SIDES];
        for (int side = 0; side < SIDES; side++) {
            counts[side] = KiteTabsBar.count(panes.get(side), getContext());
            names[side] = panes.get(side).resolveContentDescription(getContext());
        }
        show(open, counts, names);
    }
}
