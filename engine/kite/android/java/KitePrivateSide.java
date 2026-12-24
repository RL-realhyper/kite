package org.chromium.chrome.browser.tasks.tab_management;

import static org.chromium.build.NullUtil.assumeNonNull;

import android.content.Context;
import android.graphics.drawable.Drawable;

import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.ui.actions.button.DisplayButtonData;
import org.chromium.chrome.tab_ui.R;

import java.text.NumberFormat;

@NullMarked
final class KitePrivateSide implements DisplayButtonData {
    private final int mTabs;

    KitePrivateSide(int tabs) {
        mTabs = tabs;
    }

    @Override
    public String resolveText(Context context) {
        return resolveContentDescription(context);
    }

    @Override
    public String resolveContentDescription(Context context) {
        if (mTabs == 0) return "No private tabs";
        String amount = NumberFormat.getIntegerInstance().format(mTabs);
        return amount + (mTabs == 1 ? " private tab" : " private tabs");
    }

    @Override
    public Drawable resolveIcon(Context context) {
        return assumeNonNull(context.getDrawable(R.drawable.ic_incognito));
    }

    @Override
    public int hashCode() {
        return mTabs;
    }

    @Override
    public boolean equals(@Nullable Object other) {
        return other instanceof KitePrivateSide side && side.mTabs == mTabs;
    }
}
