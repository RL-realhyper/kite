package org.chromium.chrome.browser.kite;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewGroup.LayoutParams;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import org.chromium.base.Callback;
import org.chromium.build.annotations.NullMarked;
import org.chromium.chrome.R;
import org.chromium.chrome.browser.app.ChromeActivity;
import org.chromium.chrome.browser.browser_controls.BrowserStateBrowserControlsVisibilityDelegate;
import org.chromium.chrome.browser.tabmodel.TabModel;
import org.chromium.chrome.browser.tabmodel.TabModelSelector;
import org.chromium.chrome.browser.tasks.tab_management.vertical_tabs.VerticalTabsSideUiCoordinator;
import org.chromium.chrome.browser.toolbar.top.KiteBackdrop;
import org.chromium.chrome.browser.toolbar.top.KiteSwitch;
import org.chromium.chrome.browser.toolbar.top.KiteTabsLook;
import org.chromium.ui.util.KitePage;

import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Set;

@NullMarked
public final class KiteSidebar {
    private static final int EDGE_DP = 12;
    private static final int ROW_DP = 44;
    private static final int SWITCH_DP = 44;
    private static final int ORB_DP = 30;
    private static final int[] PLACES = {
        R.id.all_bookmarks_menu_id,
        R.id.open_history_menu_id,
        R.id.downloads_menu_id,
        R.id.preferences_id
    };
    private static final int[] PLACE_NAMES = {
        R.string.kite_side_bookmarks,
        R.string.kite_side_history,
        R.string.kite_side_downloads,
        R.string.kite_side_settings
    };
    private static final int[] PLACE_ICONS = {
        R.drawable.kite_bookmarks,
        R.drawable.kite_history,
        R.drawable.kite_downloads,
        R.drawable.kite_settings
    };

    private final ChromeActivity mActivity;
    private final TabModelSelector mTabs;
    private final VerticalTabsSideUiCoordinator mSidebar;
    private final View mRail;
    private final LinearLayout mColumn;
    private final LinearLayout mSpace;
    private final ImageView mOrb;
    private final TextView mSpaceName;
    private final KiteSwitch mSides;
    private final ImageView mPlus;
    private final TextView mNewTab;
    private final List<ImageView> mPlaces = new ArrayList<>();
    private final Set<TabModel> mFollowed = Collections.newSetFromMap(new IdentityHashMap<>());
    private final Callback<Integer> mCountObserver = count -> refresh();

    public static void start(
            Activity activity,
            TabModelSelector tabs,
            VerticalTabsSideUiCoordinator sidebar,
            BrowserStateBrowserControlsVisibilityDelegate topBar) {
        if (!KitePageFrame.fits(activity) || !(activity instanceof ChromeActivity)) return;
        topBar.showControlsPersistent();
        new KiteSidebar((ChromeActivity) activity, tabs, sidebar).fillWindow();
    }

    private KiteSidebar(
            ChromeActivity activity, TabModelSelector tabs, VerticalTabsSideUiCoordinator sidebar) {
        mActivity = activity;
        mTabs = tabs;
        mSidebar = sidebar;
        mRail = ((ViewGroup) sidebar.getView()).getChildAt(0);

        mOrb = new ImageView(activity);
        mOrb.setScaleType(ImageView.ScaleType.FIT_CENTER);
        mOrb.setPadding(dp(7), dp(7), dp(7), dp(7));
        mOrb.setImageTintList(ColorStateList.valueOf(0xFFFFFFFF));
        GradientDrawable orb =
                new GradientDrawable(
                        GradientDrawable.Orientation.TOP_BOTTOM,
                        new int[] {0xFF8FB8FF, 0xFF2F6BFF});
        orb.setCornerRadius(dp(10));
        mOrb.setBackground(orb);
        mSpaceName = words(16, 600);
        mSpace = row(mOrb, ORB_DP, 10, mSpaceName);
        mSpace.setOnClickListener(view -> openWorkspaces());

        mSides = new KiteSwitch(activity, SWITCH_DP);
        mSides.setOnPress(this::openSide);

        mPlus = new ImageView(activity);
        mPlus.setImageResource(R.drawable.kite_plus);
        mNewTab = words(14, 400);

        mColumn = new LinearLayout(activity);
        mColumn.setOrientation(LinearLayout.VERTICAL);
    }

    private void fillWindow() {
        View header = mRail.findViewById(R.id.vertical_tab_header_container);
        View addTab = mRail.findViewById(R.id.new_tab_button);
        LinearLayout footer = mRail.findViewById(R.id.vertical_tab_footer_container);
        header.setVisibility(View.GONE);
        addTab.setVisibility(View.GONE);
        mRail.setBackground(null);
        LinearLayout newTab = row(mPlus, 17, EDGE_DP, mNewTab);
        newTab.setOnClickListener(view -> addTab.callOnClick());
        footer.addView(newTab, 0, place(ROW_DP));

        LinearLayout.LayoutParams spacePlace = place(46);
        spacePlace.setMargins(dp(EDGE_DP), dp(14), dp(EDGE_DP), 0);
        LinearLayout.LayoutParams sidesPlace = place(SWITCH_DP);
        sidesPlace.setMargins(dp(EDGE_DP + 2), dp(10), dp(EDGE_DP + 2), dp(2));
        LinearLayout.LayoutParams placesPlace = place(ROW_DP);
        placesPlace.setMargins(dp(EDGE_DP), dp(4), dp(EDGE_DP), dp(14));

        ViewGroup window = (ViewGroup) mSidebar.getView();
        window.removeAllViews();
        mColumn.addView(mSpace, spacePlace);
        mColumn.addView(mSides, sidesPlace);
        mColumn.addView(mRail, new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f));
        mColumn.addView(places(), placesPlace);
        window.addView(
                mColumn, new ViewGroup.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));

        mColumn.addOnLayoutChangeListener(
                (view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) ->
                        view.post(this::stayAboveTaskbar));

        onPress(R.id.kite_sidebar_button, this::showOrHide);
        onPress(R.id.kite_split_button, () -> run(R.id.new_window_menu_id));
        hideSplitButtonOnOldAndroid();
        mTabs.getCurrentTabModelSupplier().addSyncObserverAndPostIfNonNull(tabs -> refresh());
        refresh();
    }

    private void stayAboveTaskbar() {
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(mColumn);
        if (insets == null) return;
        int taskbar = insets.getInsets(WindowInsetsCompat.Type.systemBars()).bottom;
        int[] place = new int[2];
        mColumn.getLocationInWindow(place);
        int bottom = place[1] + mColumn.getHeight();
        int hidden = Math.max(0, bottom - (mColumn.getRootView().getHeight() - taskbar));
        if (hidden != mColumn.getPaddingBottom()) mColumn.setPadding(0, 0, 0, hidden);
    }

    private void hideSplitButtonOnOldAndroid() {
        View split = mActivity.findViewById(R.id.kite_split_button);
        if (split != null && Build.VERSION.SDK_INT < Build.VERSION_CODES.S_V2) {
            split.setVisibility(View.GONE);
        }
    }

    private void onPress(int button, Runnable action) {
        View view = mActivity.findViewById(button);
        if (view != null) view.setOnClickListener(pressed -> action.run());
    }

    private LinearLayout places() {
        LinearLayout places = new LinearLayout(mActivity);
        for (int place = 0; place < PLACES.length; place++) {
            int action = PLACES[place];
            ImageView button = new ImageView(mActivity);
            button.setScaleType(ImageView.ScaleType.FIT_CENTER);
            button.setPadding(dp(12), dp(12), dp(12), dp(12));
            button.setImageResource(PLACE_ICONS[place]);
            button.setContentDescription(mActivity.getString(PLACE_NAMES[place]));
            button.setTooltipText(button.getContentDescription());
            button.setFocusable(true);
            button.setOnClickListener(view -> run(action));
            LinearLayout.LayoutParams where = new LinearLayout.LayoutParams(dp(ROW_DP), dp(ROW_DP));
            where.setMarginEnd(dp(2));
            places.addView(button, where);
            mPlaces.add(button);
        }
        return places;
    }

    private void refresh() {
        TabModel normal = follow(mTabs.getModel(false));
        TabModel hidden = follow(mTabs.getModel(true));
        boolean isPrivate = mTabs.isIncognitoBrandedModelSelected();
        int text = KiteTabsLook.text(mActivity, isPrivate);
        int quiet = KiteTabsLook.quiet(text);

        mColumn.setBackground(new KiteBackdrop(mColumn, isPrivate));
        mOrb.setImageResource(isPrivate ? R.drawable.kite_private : R.drawable.kite_home);
        mSpaceName.setText(isPrivate ? R.string.kite_side_private : R.string.kite_side_personal);
        mSpaceName.setTextColor(text);
        mSpace.setBackground(pressable(text, 15));

        String[] counts = {number(normal.getCount()), number(hidden.getCount())};
        CharSequence[] names = {
            amount(R.plurals.kite_side_tabs, normal), amount(R.plurals.kite_side_private_tabs, hidden)
        };
        mSides.show(isPrivate ? 1 : 0, counts, names);

        mNewTab.setText(isPrivate ? R.string.kite_side_new_private : R.string.kite_side_new);
        mNewTab.setTextColor(quiet);
        mPlus.setImageTintList(ColorStateList.valueOf(quiet));
        ((View) mNewTab.getParent()).setBackground(pressable(text, 14));
        for (ImageView place : mPlaces) {
            place.setImageTintList(ColorStateList.valueOf(text));
            place.setBackground(pressable(text, 22));
        }
    }

    private TabModel follow(TabModel tabs) {
        if (mFollowed.add(tabs)) tabs.getTabCountSupplier().addSyncObserver(mCountObserver);
        return tabs;
    }

    private void openSide(int side) {
        boolean isPrivate = side == 1;
        if (mTabs.getModel(isPrivate).getCount() == 0) {
            run(isPrivate ? R.id.new_incognito_tab_menu_id : R.id.new_tab_menu_id);
        } else {
            mTabs.selectModel(isPrivate);
        }
    }

    private void openWorkspaces() {
        KitePages.open(
                R.id.kite_workspaces_id, mActivity.getActivityTab(), mActivity.getTabCreator(false));
    }

    private void showOrHide() {
        if (mSidebar.canShowRail()) {
            mSidebar.toggleCollapseState();
            return;
        }
        View allTabs = mActivity.findViewById(R.id.tab_switcher_button);
        if (allTabs != null) allTabs.callOnClick();
    }

    private void run(int action) {
        mActivity.onMenuOrKeyboardAction(action, false, null, null);
    }

    private LinearLayout row(ImageView icon, int iconDp, int startDp, TextView title) {
        LinearLayout row = new LinearLayout(mActivity);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(startDp), 0, dp(10), 0);
        row.setFocusable(true);
        icon.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        LinearLayout.LayoutParams titlePlace =
                new LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f);
        titlePlace.setMarginStart(dp(10));
        row.addView(icon, new LinearLayout.LayoutParams(dp(iconDp), dp(iconDp)));
        row.addView(title, titlePlace);
        return row;
    }

    private TextView words(int size, int weight) {
        TextView words = new TextView(mActivity);
        words.setTextSize(TypedValue.COMPLEX_UNIT_SP, size);
        words.setTypeface(
                Typeface.create(KitePage.letters(mActivity), weight, false));
        words.setSingleLine(true);
        return words;
    }

    private RippleDrawable pressable(int text, int cornerDp) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(0xFFFFFFFF);
        shape.setCornerRadius(dp(cornerDp));
        return new RippleDrawable(
                ColorStateList.valueOf((text & 0x00FFFFFF) | 0x1F000000),
                new ColorDrawable(0),
                shape);
    }

    private LinearLayout.LayoutParams place(int heightDp) {
        return new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, dp(heightDp));
    }

    private String amount(int words, TabModel tabs) {
        int count = tabs.getCount();
        return mActivity.getResources().getQuantityString(words, count, count);
    }

    private static String number(int count) {
        return NumberFormat.getIntegerInstance().format(count);
    }

    private int dp(int size) {
        return Math.round(size * mActivity.getResources().getDisplayMetrics().density);
    }
}
