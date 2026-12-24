package org.chromium.chrome.browser.kite;

import android.app.Activity;
import android.content.Context;
import android.content.res.Resources;
import android.util.SparseIntArray;

import org.chromium.base.ContextUtils;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.R;
import org.chromium.chrome.browser.app.ChromeActivity;
import org.chromium.chrome.browser.tabmodel.TabModelSelector;
import org.chromium.chrome.browser.ui.appmenu.AppMenuPropertiesDelegate;
import org.chromium.ui.util.KitePage;

@NullMarked
public class KiteMenuPlan implements AppMenuPropertiesDelegate.KiteMenuLook {
    private static final int[] QUICK_BUTTONS = {
        R.id.share_menu_id, R.id.bookmark_this_page_id, R.id.find_in_page_id, R.id.reload_menu_id
    };
    private static final int[] TILES = {
        R.id.kite_vpn_id,
        R.id.kite_shield_id,
        R.id.new_incognito_tab_menu_id,
        R.id.quick_delete_menu_id,
        R.id.new_tab_menu_id
    };
    private static final int[] ROWS = {
        R.id.kite_update_id,
        R.id.all_bookmarks_menu_id,
        R.id.open_history_menu_id,
        R.id.downloads_menu_id,
        R.id.kite_block_element_id,
        R.id.kite_yours_id,
        R.id.preferences_id
    };
    private static final SparseIntArray ICONS = new SparseIntArray();

    static {
        ICONS.put(R.id.share_menu_id, R.drawable.kite_share);
        ICONS.put(R.id.bookmark_this_page_id, R.drawable.kite_save);
        ICONS.put(R.id.find_in_page_id, R.drawable.kite_find);
        ICONS.put(R.id.reload_menu_id, R.drawable.kite_reload);
        ICONS.put(R.id.new_incognito_tab_menu_id, R.drawable.kite_private);
        ICONS.put(R.id.quick_delete_menu_id, R.drawable.kite_trash);
        ICONS.put(R.id.new_tab_menu_id, R.drawable.kite_plus);
        ICONS.put(R.id.all_bookmarks_menu_id, R.drawable.kite_bookmarks);
        ICONS.put(R.id.open_history_menu_id, R.drawable.kite_history);
        ICONS.put(R.id.downloads_menu_id, R.drawable.kite_downloads);
        ICONS.put(R.id.preferences_id, R.drawable.kite_settings);
        ICONS.put(R.id.forward_menu_id, R.drawable.kite_forward);
        ICONS.put(R.id.offline_page_id, R.drawable.kite_downloads);
        ICONS.put(R.id.info_menu_id, R.drawable.kite_info);
        ICONS.put(R.id.recent_tabs_menu_id, R.drawable.kite_recent);
        ICONS.put(R.id.translate_id, R.drawable.kite_language);
        ICONS.put(R.id.reader_mode_menu_id, R.drawable.kite_reader);
        ICONS.put(R.id.print_id, R.drawable.kite_print);
        ICONS.put(R.id.request_desktop_site_id, R.drawable.kite_desktop);
        ICONS.put(R.id.page_zoom_id, R.drawable.kite_zoom);
        ICONS.put(R.id.homepage_menu_id, R.drawable.kite_home);
        ICONS.put(R.id.help_id, R.drawable.kite_help);
    }

    private final Context mContext;
    private final boolean mIsPrivate;

    public KiteMenuPlan(Context context) {
        mContext = context;
        mIsPrivate = isPrivateTabOpen(context);
    }

    private static boolean isPrivateTabOpen(Context context) {
        Activity activity = ContextUtils.activityFromContext(context);
        if (!(activity instanceof ChromeActivity)) return false;
        TabModelSelector tabs = ((ChromeActivity) activity).getTabModelSelectorSupplier().get();
        return tabs != null && tabs.isIncognitoBrandedModelSelected();
    }

    @Override
    public int[] quickButtons() {
        return QUICK_BUTTONS;
    }

    @Override
    public int[] tiles() {
        return TILES;
    }

    @Override
    public int[] rows() {
        return ROWS;
    }

    @Override
    public int icon(int id) {
        return ICONS.get(id, Resources.ID_NULL);
    }

    @Override
    public int font() {
        return KitePage.lettersId();
    }

    @Override
    public String more() {
        return mContext.getString(R.string.kite_more);
    }

    @Override
    public int moreIcon() {
        return R.drawable.kite_more;
    }

    @Override
    public @Nullable String title(int id, boolean chosen) {
        if (id == R.id.share_menu_id) return mContext.getString(R.string.kite_share);
        if (id == R.id.find_in_page_id) return mContext.getString(R.string.kite_find);
        if (id == R.id.reload_menu_id) return mContext.getString(R.string.kite_reload);
        if (id == R.id.new_incognito_tab_menu_id) return mContext.getString(R.string.kite_private);
        if (id == R.id.quick_delete_menu_id) return mContext.getString(R.string.kite_delete);
        if (id == R.id.bookmark_this_page_id) {
            return mContext.getString(chosen ? R.string.kite_saved : R.string.kite_save);
        }
        return null;
    }

    @Override
    public @Nullable String note(int id) {
        if (id == R.id.new_incognito_tab_menu_id) {
            return mContext.getString(R.string.kite_private_note);
        }
        if (id == R.id.quick_delete_menu_id) return mContext.getString(R.string.kite_delete_note);
        if (id == R.id.new_tab_menu_id) return mContext.getString(R.string.kite_new_tab_note);
        if (id == R.id.kite_vpn_id) {
            return mContext.getString(KiteBridge.vpnIsOn() ? R.string.kite_on : R.string.kite_off);
        }
        if (id == R.id.kite_update_id && KiteBridge.hasUpdate()) {
            return mContext.getString(R.string.kite_update_ready);
        }
        return null;
    }

    @Override
    public boolean isOn(int id) {
        return id == R.id.kite_vpn_id && KiteBridge.vpnIsOn();
    }

    @Override
    public boolean isPrivate() {
        return mIsPrivate;
    }
}
