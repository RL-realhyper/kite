CHROME = "chrome/android/java/src/org/chromium/chrome/browser"
WIDGET = "components/browser_ui/widget/android"
WIDGET_JAVA = f"{WIDGET}/java/src/org/chromium/components/browser_ui/widget"
LIST = f"{WIDGET_JAVA}/selectable_list"
BOOKMARKS = "chrome/browser/bookmarks/android/java/src/org/chromium/chrome/browser/bookmarks"
DOWNLOADS = "chrome/browser/download/internal/android/java"
DOWNLOADS_JAVA = f"{DOWNLOADS}/src/org/chromium/chrome/browser/download/home"
UI = "ui/android"
TOOLBAR = "chrome/browser/ui/android/toolbar/java/src/org/chromium/chrome/browser/toolbar"
OMNIBOX = "chrome/browser/ui/android/omnibox/java/src/org/chromium/chrome/browser/omnibox"

JAVA = {"KiteRows.java": WIDGET_JAVA}

STYLES = "components/browser_ui/styles/android/java/res/drawable"
FILES = {
    "pages/drawable/kite_page_back.xml": f"{UI}/java/res/drawable/kite_page_back.xml",
    "pages/drawable/ic_search_24dp.xml": f"{UI}/java/res/drawable/ic_search_24dp.xml",
    "pages/drawable/ic_globe_24dp.xml": f"{UI}/java/res/drawable/ic_globe_24dp.xml",
    "pages/drawable/ic_history_24dp.xml": f"{STYLES}/ic_history_24dp.xml",
    "pages/drawable/omnibox_not_secure_warning.xml": "components/omnibox/browser/android/java/res/drawable/omnibox_not_secure_warning.xml",
    "pages/drawable/ic_star_24dp.xml": f"{STYLES}/ic_star_24dp.xml",
    "pages/drawable/north_west_24dp.xml": "chrome/browser/ui/android/omnibox/java/res/drawable/north_west_24dp.xml",
}


PAGE_TITLE = """    <style name="TextAppearance.KitePageTitle" parent="android:TextAppearance.Material">
        <item name="android:fontFamily">@font/kite_title</item>
        <item name="android:textSize">34sp</item>
    </style>
"""

CLOSE_WITH_BACK = """    public void closeWithBack(@IdRes int closeItem) {
        mCloseItem = closeItem;
        mShowBackInNormalView = true;
        hideCloseItem();
        setNavigationButton(NavigationButton.NORMAL_VIEW_BACK);
    }

    protected boolean closesHere() {
        return mCloseItem != Resources.ID_NULL;
    }

    private void hideCloseItem() {
        MenuItem close = mCloseItem == Resources.ID_NULL ? null : getMenu().findItem(mCloseItem);
        if (close != null) close.setVisible(false);
    }

"""

BACK_PRESSED = """            case NavigationButton.NORMAL_VIEW_BACK:
            case NavigationButton.CLOSE:
                onNavigationBack();
"""
KITE_BACK_PRESSED = """            case NavigationButton.NORMAL_VIEW_BACK:
            case NavigationButton.CLOSE:
                if (closesHere()) {
                    getMenu().performIdentifierAction(mCloseItem, 0);
                    break;
                }
                onNavigationBack();
"""
OLD_ARROW = """                UiUtils.getTintedDrawable(
                        getContext(),
                        R.drawable.ic_arrow_back_white_24dp,
                        R.color.default_icon_color_tint_list);
        mNavigationIconDrawable.setAutoMirrored(true);
"""
OLD_TITLE = """        setTitleTextAppearance(getContext(), R.style.TextAppearance_Headline_Primary);
"""
KITE_TITLE = """        setTitleTextAppearance(getContext(), KitePage.titleStyleId());
        setTitleTextColor(KitePage.text(getContext()));
"""

STATE_AT_TOP = """        mNavigationButtonState = navigationButtonState;
"""
KITE_STATE_AT_TOP = """        mNavigationButtonState = navigationButtonState;
        if (closesHere()) navigationButtonState = NavigationButton.NORMAL_VIEW_BACK;
"""
CLOSES_AT_TOP = """    @Override
    protected boolean closesHere() {
        return super.closesHere() && mNavigationButtonState == NavigationButton.NONE;
    }

"""

SKY_BARS = """    @Override
    protected void initializeSystemBarColors(EdgeToEdgeSystemBarColorHelper bars) {
        bars.setStatusBarColor(KitePage.skyTop(this));
        bars.setNavigationBarColor(KitePage.ground(this));
    }

"""

LIST_COLOUR = """        return mCache.getColor(
                isIncognito()
                        ? R.color.%s
                        : R.color.%s);
"""
CALM_LIST = """        if (!isIncognito()) return KitePage.ground(mContext);
        return mCache.getColor(R.color.omnibox_dropdown_bg_incognito);
"""
ROWS = "    public @ColorInt int getStandardSuggestionBackgroundColor() {\n"
CLEAR_ROWS = CALM_LIST.replace("KitePage.ground(mContext)", "android.graphics.Color.TRANSPARENT")

UPGRADES = {
    f"{OMNIBOX}/styles/OmniboxResourceProvider.java": [(ROWS + CALM_LIST, ROWS + CLEAR_ROWS)],
}

EDITS = {
    f"{TOOLBAR}/LocationBarModel.java": [
        (
            "                    return UrlBarData.create(\n"
            "                            gurl, displayUrl, 0, displayUrl.length(), /* editingText= */ null);\n",
            "                    displayUrl =\n"
            "                            displayUrl\n"
            "                                    .replaceFirst(\"^chrome://\", \"kite://\")\n"
            "                                    .replaceFirst(\"/$\", \"\");\n"
            "                    return UrlBarData.create(\n"
            "                            gurl, displayUrl, 0, displayUrl.length(), /* editingText= */ null);\n",
        ),
    ],
    f"{TOOLBAR}/ToolbarPositionController.java": [
        (
            "                || tabSwitcherShowing\n"
            "                || isOmniboxFocused\n"
            "                || isFindInPageShowing\n",
            "                || tabSwitcherShowing\n                || isFindInPageShowing\n",
        ),
    ],
    f"{OMNIBOX}/styles/OmniboxResourceProvider.java": [
        (
            "        return getUrlBarSecondaryTextColor(context, brandedColorScheme);\n    }\n",
            "        return getUrlBarPrimaryTextColor(context, brandedColorScheme);\n    }\n",
        ),
        (LIST_COLOUR % ("omnibox_dropdown_bg_incognito", "omnibox_suggestion_dropdown_bg"), CALM_LIST),
        (
            ROWS + LIST_COLOUR % ("search_suggestion_bg_color_incognito", "search_suggestion_bg_color"),
            ROWS + CLEAR_ROWS,
        ),
        (
            "        @ColorInt int baseColor = getStandardSuggestionBackgroundColor();\n",
            "        @ColorInt int baseColor = getSuggestionsDropdownBackgroundColor();\n",
        ),
        (
            "import org.chromium.ui.util.ColorUtils;\n",
            "import org.chromium.ui.util.ColorUtils;\nimport org.chromium.ui.util.KitePage;\n",
        ),
    ],
    f"{OMNIBOX}/suggestions/OmniboxSuggestionsContainer.java": [
        (
            "        mOmniboxAlignment = omniboxAlignment;\n        mDropdown.setPaddingRelative(\n",
            "        mOmniboxAlignment = omniboxAlignment;\n"
            "        if (mDropdown.getLayoutManager() instanceof LinearLayoutManager rows) {\n"
            "            rows.setStackFromEnd(omniboxAlignment.top == 0);\n"
            "        }\n"
            "        mDropdown.setPaddingRelative(\n",
        ),
        (
            "import androidx.annotation.VisibleForTesting;\n",
            "import androidx.annotation.VisibleForTesting;\n"
            "import androidx.recyclerview.widget.LinearLayoutManager;\n",
        ),
    ],
    f"{CHROME}/tabbed_mode/TabbedRootUiCoordinator.java": [
        (
            "        super.onFinishNativeInitialization();\n        assert mLayoutManager != null;\n",
            "        super.onFinishNativeInitialization();\n        assert mLayoutManager != null;\n"
            "        KiteScrollPill.start(\n"
            "                mActivity, mBrowserControlsManager, mActivityTabProvider, mFullscreenManager);\n",
        ),
        (
            "import org.chromium.chrome.browser.kite.KiteSidebar;\n",
            "import org.chromium.chrome.browser.kite.KiteSidebar;\n"
            "import org.chromium.chrome.browser.kite.KiteScrollPill;\n",
        ),
    ],
    "chrome/android/chrome_java_sources.gni": [
        (
            '  "java/src/org/chromium/chrome/browser/tabbed_mode/TabbedRootUiCoordinator.java",\n',
            '  "java/src/org/chromium/chrome/browser/kite/KiteScrollPill.java",\n'
            '  "java/src/org/chromium/chrome/browser/tabbed_mode/TabbedRootUiCoordinator.java",\n',
        ),
    ],
    f"{UI}/BUILD.gn": [
        (
            '    "java/res/drawable/custom_toast_background.xml",\n',
            '    "java/res/drawable/custom_toast_background.xml",\n'
            '    "java/res/drawable/kite_page_back.xml",\n',
        ),
    ],
    f"{UI}/java/res/values/styles.xml": [("</resources>", PAGE_TITLE + "</resources>")],
    f"{WIDGET}/BUILD.gn": [
        (
            '    "java/src/org/chromium/components/browser_ui/widget/FadingShadow.java",\n',
            '    "java/src/org/chromium/components/browser_ui/widget/FadingShadow.java",\n'
            '    "java/src/org/chromium/components/browser_ui/widget/KiteRows.java",\n',
        ),
    ],
    f"{LIST}/SelectableListToolbar.java": [
        (
            "        mNormalBackgroundColor = SemanticColorUtils.getDefaultBgColor(getContext());\n",
            "        mNormalBackgroundColor = Color.TRANSPARENT;\n",
        ),
        ("import org.chromium.components.browser_ui.styles.SemanticColorUtils;\n", ""),
        (OLD_TITLE, KITE_TITLE),
        (OLD_ARROW, "                KitePage.back(getContext());\n"),
        (BACK_PRESSED, KITE_BACK_PRESSED),
        (
            "    protected void showNormalView() {\n",
            CLOSE_WITH_BACK + "    protected void showNormalView() {\n",
        ),
        (
            "        getMenu().setGroupVisible(mNormalGroupResId, true);\n"
            "        getMenu().setGroupVisible(mSelectedGroupResId, false);\n"
            "        if (mHasSearchView) {\n",
            "        getMenu().setGroupVisible(mNormalGroupResId, true);\n"
            "        getMenu().setGroupVisible(mSelectedGroupResId, false);\n"
            "        hideCloseItem();\n"
            "        if (mHasSearchView) {\n",
        ),
        (
            "    private @Nullable Drawable mMenuButton;\n",
            "    private @Nullable Drawable mMenuButton;\n    private @IdRes int mCloseItem;\n",
        ),
        (
            "import org.chromium.ui.util.KeyboardNavigationListener;\n",
            "import org.chromium.ui.util.KeyboardNavigationListener;\n"
            "import org.chromium.ui.util.KitePage;\n",
        ),
    ],
    f"{LIST}/SelectableListLayout.java": [
        (
            "        setFocusable(true);\n        setFocusableInTouchMode(true);\n    }\n",
            "        setFocusable(true);\n        setFocusableInTouchMode(true);\n"
            "        setBackground(KitePage.sky(getContext()));\n    }\n",
        ),
        (
            "        boolean showShadow = mRecyclerView.canScrollVertically(-1);\n"
            "        mToolbarShadow.setVisibility(showShadow ? View.VISIBLE : View.GONE);\n",
            "        mToolbarShadow.setVisibility(View.GONE);\n",
        ),
        (
            "        setEmptyStateImageRes(imageResId);\n"
            "        setEmptyStateViewText(emptyHeadingStringResId, emptySubheadingString);\n",
            "        setEmptyStateImageRes(imageResId);\n"
            "        mEmptyImageView.setVisibility(View.GONE);\n"
            "        setEmptyStateViewText(emptyHeadingStringResId, emptySubheadingString);\n",
        ),
        (
            "import org.chromium.ui.util.CommonOnLayoutChangeListeners;\n",
            "import org.chromium.ui.util.CommonOnLayoutChangeListeners;\n"
            "import org.chromium.ui.util.KitePage;\n",
        ),
    ],
    f"{CHROME}/SnackbarActivity.java": [
        (
            "    @Override\n    protected void onStart() {\n",
            SKY_BARS + "    @Override\n    protected void onStart() {\n",
        ),
        (
            "        super.onCreateInternal(savedInstanceState);\n",
            "        super.onCreateInternal(savedInstanceState);\n"
            "        UiUtils.setStatusBarColor(getWindow(), KitePage.skyTop(this));\n",
        ),
        (
            "import org.chromium.chrome.browser.ui.messages.snackbar.SnackbarManager.SnackbarManageable;\n",
            "import org.chromium.chrome.browser.ui.messages.snackbar.SnackbarManager.SnackbarManageable;\n"
            "import org.chromium.ui.UiUtils;\n"
            "import org.chromium.ui.edge_to_edge.EdgeToEdgeSystemBarColorHelper;\n"
            "import org.chromium.ui.util.KitePage;\n",
        ),
    ],
    f"{CHROME}/history/HistoryManagerToolbar.java": [
        (
            "        if (!mManager.isDisplayedInSeparateActivity()) {\n"
            "            getMenu().removeItem(R.id.close_menu_id);\n"
            "        }\n",
            "        if (mManager.isDisplayedInSeparateActivity()) {\n"
            "            closeWithBack(R.id.close_menu_id);\n"
            "        } else {\n"
            "            getMenu().removeItem(R.id.close_menu_id);\n"
            "        }\n",
        ),
    ],
    f"{CHROME}/history/HistoryContentManager.java": [
        (
            "        mRecyclerView.setAdapter(mHistoryAdapter);\n        mRecyclerView.setHasFixedSize(true);\n",
            "        mRecyclerView.setAdapter(mHistoryAdapter);\n        mRecyclerView.setHasFixedSize(true);\n"
            "        mRecyclerView.addItemDecoration(\n"
            "                new KiteRows(DateDividedAdapter.ItemViewType.NORMAL));\n",
        ),
        (
            "import org.chromium.components.browser_ui.widget.selectable_list.SelectableItemViewHolder;\n",
            "import org.chromium.components.browser_ui.widget.DateDividedAdapter;\n"
            "import org.chromium.components.browser_ui.widget.KiteRows;\n"
            "import org.chromium.components.browser_ui.widget.selectable_list.SelectableItemViewHolder;\n",
        ),
    ],
    f"{BOOKMARKS}/BookmarkToolbar.java": [
        (
            "        if (!isDialogUi) getMenu().removeItem(R.id.close_menu_id);\n",
            "        if (isDialogUi) {\n"
            "            closeWithBack(R.id.close_menu_id);\n"
            "        } else {\n"
            "            getMenu().removeItem(R.id.close_menu_id);\n"
            "        }\n",
        ),
        (
            "        } else if (!mIsSelectionEnabled && mNavigationButtonState == NavigationButton.NONE) {\n",
            "        } else if (!mIsSelectionEnabled\n"
            "                && !closesHere()\n"
            "                && mNavigationButtonState == NavigationButton.NONE) {\n",
        ),
        (STATE_AT_TOP, KITE_STATE_AT_TOP),
        (
            "    void setDragEnabled(boolean dragEnabled) {\n",
            CLOSES_AT_TOP + "    void setDragEnabled(boolean dragEnabled) {\n",
        ),
    ],
    f"{BOOKMARKS}/BookmarkUiPrefs.java": [
        (
            "INITIAL_BOOKMARK_ROW_DISPLAY_PREF =\n            BookmarkRowDisplayPref.VISUAL;\n",
            "INITIAL_BOOKMARK_ROW_DISPLAY_PREF =\n            BookmarkRowDisplayPref.COMPACT;\n",
        ),
    ],
    f"{BOOKMARKS}/BookmarkManagerCoordinator.java": [
        (
            "                        edgeToEdgePadAdjusterGenerator);\n        if (isDesktopLayoutEnabled) {\n",
            "                        edgeToEdgePadAdjusterGenerator);\n"
            "        mRecyclerView.addItemDecoration(\n"
            "                new KiteRows(\n"
            "                        ViewType.IMPROVED_BOOKMARK_VISUAL,\n"
            "                        ViewType.IMPROVED_BOOKMARK_COMPACT));\n"
            "        if (isDesktopLayoutEnabled) {\n",
        ),
        (
            "import org.chromium.components.browser_ui.widget.dragreorder.DragReorderableRecyclerViewAdapter;\n",
            "import org.chromium.components.browser_ui.widget.KiteRows;\n"
            "import org.chromium.components.browser_ui.widget.dragreorder.DragReorderableRecyclerViewAdapter;\n",
        ),
    ],
    f"{DOWNLOADS}/res/layout/download_home_toolbar.xml": [
        (
            '        android:background="@macro/toolbar_background_primary" />\n',
            '        android:background="@android:color/transparent" />\n',
        ),
    ],
    f"{DOWNLOADS_JAVA}/DownloadManagerCoordinatorImpl.java": [
        (
            "        mMainView.setBackgroundColor(SemanticColorUtils.getDefaultBgColor(mActivity));\n",
            "        mMainView.setBackground(KitePage.sky(mActivity));\n",
        ),
        (
            "import org.chromium.ui.modaldialog.ModalDialogManager;\n",
            "import org.chromium.ui.modaldialog.ModalDialogManager;\nimport org.chromium.ui.util.KitePage;\n",
        ),
        ("import org.chromium.components.browser_ui.styles.SemanticColorUtils;\n", ""),
    ],
    f"{DOWNLOADS_JAVA}/toolbar/ToolbarCoordinator.java": [
        (
            "        if (!config.isSeparateActivity) mToolbar.removeMenuItem(R.id.close_menu_id);\n",
            "        if (config.isSeparateActivity) {\n"
            "            mToolbar.closeWithBack(R.id.close_menu_id);\n"
            "        } else {\n"
            "            mToolbar.removeMenuItem(R.id.close_menu_id);\n"
            "        }\n",
        ),
    ],
    f"{DOWNLOADS_JAVA}/list/DateOrderedListView.java": [
        (
            "        mView.addItemDecoration(new ItemDecorationImpl());\n",
            "        mView.addItemDecoration(new ItemDecorationImpl());\n"
            "        KiteSlide.addTo(\n"
            "                mView, mModel, ListUtils.ViewType.GENERIC, ListUtils.ViewType.IN_PROGRESS);\n",
        ),
    ],
}
