package org.chromium.chrome.browser.kite;

import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.R;
import org.chromium.chrome.browser.tab.Tab;
import org.chromium.chrome.browser.tab.TabLaunchType;
import org.chromium.chrome.browser.tabmodel.TabCreator;

@NullMarked
public class KitePages {
    private static final String ADDRESS = "chrome://kite/";

    private KitePages() {}

    public static boolean open(int menuItem, @Nullable Tab tab, TabCreator tabs) {
        if (menuItem == R.id.kite_block_element_id) {
            KiteBridge.blockElement(tab == null ? null : tab.getWebContents());
            return true;
        }
        String page = pageFor(menuItem);
        if (page == null) return false;
        tabs.launchUrl(ADDRESS + page, TabLaunchType.FROM_CHROME_UI);
        return true;
    }

    private static @Nullable String pageFor(int menuItem) {
        if (menuItem == R.id.kite_workspaces_id) return "workspaces";
        if (menuItem == R.id.kite_sync_id) return "sync";
        if (menuItem == R.id.kite_vpn_id) return "vpn";
        return null;
    }
}
