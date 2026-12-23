HOME = "chrome/android/java/src/org/chromium/chrome/browser"
TOOLBAR = "chrome/browser/ui/android/toolbar/java"
TOOLBAR_TOP = f"{TOOLBAR}/src/org/chromium/chrome/browser/toolbar/top"
FEED = "chrome/android/feed/core/java/src/org/chromium/chrome/browser/feed/FeedSurfaceCoordinator.java"
WIDGET = "components/browser_ui/widget/android/java/res"

TABS_IN_MIDDLE = """        <org.chromium.chrome.browser.toolbar.top.ToggleTabStackButton
            android:id="@+id/tab_switcher_button"
            style="@style/ToolbarHoverableButton"
            android:layout_gravity="top"
            android:clickable="false"
            app:menuMaxWidth="@dimen/tab_switcher_menu_width"
            app:menuVerticalOverlapAnchor="false"/>

"""

TABS_AT_START = """    <org.chromium.chrome.browser.toolbar.top.ToggleTabStackButton
        android:id="@+id/tab_switcher_button"
        style="@style/ToolbarHoverableButton"
        android:layout_width="60dp"
        android:layout_gravity="top|start"
        android:paddingStart="10dp"
        android:clickable="false"
        app:menuMaxWidth="@dimen/tab_switcher_menu_width"
        app:menuVerticalOverlapAnchor="false"/>

"""

HOME_BUTTON = """    <org.chromium.chrome.browser.toolbar.home_button.HomeButton
        android:id="@+id/home_button"
        style="@style/ToolbarHoverableButton"
"""

BUTTONS_AT_END = """        android:id="@+id/toolbar_buttons"
        android:orientation="horizontal"
"""

DRAW_TABS = """        // Draw the tab stack button and associated text if necessary.
        ToggleTabStackButtonCoordinator tabSwitcherButtonCoordinator =
                getTabSwitcherButtonCoordinator();
        if (tabSwitcherButtonCoordinator != null
                && tabSwitcherButtonCoordinator.isVisible()
                && mUrlExpansionFraction != 1f) {
            // Draw the tab stack button image.
            tabSwitcherButtonCoordinator.draw(mToolbarButtonsContainer, canvas);
        }

"""

CONTINUE_CARD = """    <org.chromium.chrome.browser.ntp.KiteContinueCard
        android:layout_width="match_parent"
        android:layout_height="wrap_content" />

"""

BLOCKED_LINE = "    <org.chromium.chrome.browser.ntp.KiteBlockedLine\n"

LETTER = """        mIconGenerator.setBackgroundColor(fallbackColor);
        Bitmap icon = mIconGenerator.generateIconForUrl(tile.getUrl());
        tile.setIcon(new BitmapDrawable(mContext.getResources(), icon));
        tile.setIconTint(null);
"""

KITE_LETTER = """        mIconGenerator.setBackgroundColor(android.graphics.Color.TRANSPARENT);
        Bitmap icon = mIconGenerator.generateIconForUrl(tile.getUrl());
        tile.setIcon(new BitmapDrawable(mContext.getResources(), icon));
        tile.setIconTint(
                android.content.res.ColorStateList.valueOf(
                        mContext.getColor(R.color.kite_welcome_accent)));
"""

SIZES = [
    ("tile_view_width_condensed", 64, 76),
    ("tile_view_min_height", 86, 98),
    ("tile_view_icon_size", 48, 60),
    ("tile_view_icon_size_modern", 24, 30),
    ("tile_view_icon_text_size", 20, 39),
    ("tile_view_monogram_size_modern", 26, 34),
    ("tile_view_icon_margin_top_modern", 19, 23),
    ("tile_view_monogram_margin_top_modern", 18, 21),
    ("tile_view_icon_background_corner_radius", 16, 20),
    ("tile_view_title_margin_top_modern", 64, 76),
]

EDITS = {
    FEED: [
        (
            "                            mActivity, mRootView, mUiConfig, mDefaultBackgroundColor);\n",
            "                            mActivity, mRootView, mUiConfig, Color.TRANSPARENT);\n",
        ),
        (
            "            mNtpCustomizationConfigManager.addListener(\n",
            "            setBackgroundColor(mDefaultBackgroundColor);\n"
            "            mNtpCustomizationConfigManager.addListener(\n",
        ),
    ],
    f"{HOME}/ntp/NewTabPageLayout.java": [
        (
            "        setBackgroundColor(ChromeSemanticColorUtils.getHomeSurfaceBackgroundColor(getContext()));\n",
            "        setBackgroundColor(android.graphics.Color.TRANSPARENT);\n",
        ),
    ],
    f"{HOME}/ntp/NewTabPage.java": [
        (
            "        mBackgroundColor = ChromeSemanticColorUtils.getHomeSurfaceBackgroundColor(activity);\n",
            "        mBackgroundColor = KiteSky.horizon(activity);\n",
        ),
    ],
    f"{HOME}/ui/system/StatusBarColorController.java": [
        (
            "        mDefaultBackgroundColorForNtp =\n"
            "                ChromeSemanticColorUtils.getHomeSurfaceBackgroundColor(activity);\n",
            "        mDefaultBackgroundColorForNtp =\n"
            "                org.chromium.chrome.browser.ntp.KiteSky.zenith(activity);\n",
        ),
        (
            "        mBackgroundColorForNtp = ntpCustomizationConfigManager.getBackgroundColor(context);\n",
            "        if (ntpCustomizationConfigManager.getBackgroundType() != NtpBackgroundType.DEFAULT) {\n"
            "            mBackgroundColorForNtp = ntpCustomizationConfigManager.getBackgroundColor(context);\n"
            "        }\n",
        ),
    ],
    "chrome/android/java/res/layout/new_tab_page_layout.xml": [
        (BLOCKED_LINE, CONTINUE_CARD + BLOCKED_LINE),
    ],
    "chrome/android/java/res/layout/mv_tiles_layout.xml": [
        ('    android:scrollbars="none">\n', '    android:fillViewport="true"\n    android:scrollbars="none">\n'),
    ],
    f"{HOME}/suggestions/tile/MostVisitedTilesLayout.java": [
        (
            "        if (mIsLff) {\n            updateEdgeMarginLff(MeasureSpec.getSize(widthMeasureSpec));\n        }\n",
            "        int width = MeasureSpec.getSize(widthMeasureSpec);\n"
            "        if (!mIsLff && width > 0) {\n"
            "            setMeasuredDimension(width, KiteTileGrid.measure(this, width));\n"
            "            return;\n        }\n"
            "        if (mIsLff) updateEdgeMarginLff(width);\n",
        ),
        (
            "        super.onLayout(changed, left, top, right, bottom);\n",
            "        if (mIsLff) {\n"
            "            super.onLayout(changed, left, top, right, bottom);\n"
            "        } else {\n"
            "            KiteTileGrid.layout(this, right - left);\n        }\n",
        ),
    ],
    f"{HOME}/suggestions/tile/TileRenderer.java": [(LETTER, KITE_LETTER)],
    f"{WIDGET}/values/dimens.xml": [
        (f'<dimen name="{name}">{old}dp<', f'<dimen name="{name}">{new}dp<') for name, old, new in SIZES
    ],
    "chrome/android/chrome_java_sources.gni": [
        (
            '  "java/src/org/chromium/chrome/browser/ntp/NewTabPage.java",\n',
            '  "java/src/org/chromium/chrome/browser/ntp/KiteContinueCard.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/NewTabPage.java",\n',
        ),
        (
            '  "java/src/org/chromium/chrome/browser/suggestions/tile/MostVisitedTilesLayout.java",\n',
            '  "java/src/org/chromium/chrome/browser/suggestions/tile/KiteTileGrid.java",\n'
            '  "java/src/org/chromium/chrome/browser/suggestions/tile/MostVisitedTilesLayout.java",\n',
        ),
    ],
    f"{TOOLBAR}/res/layout/toolbar_phone.xml": [
        (HOME_BUTTON, TABS_AT_START + HOME_BUTTON + '        android:layout_width="0dp"\n        android:layout_height="0dp"\n'),
        (TABS_IN_MIDDLE, ""),
        (BUTTONS_AT_END, BUTTONS_AT_END + '        android:paddingEnd="10dp"\n'),
    ],
    f"{TOOLBAR_TOP}/ToolbarPhone.java": [
        (
            "            mHomeButton = findViewById(R.id.home_button);\n",
            "            mHomeButton = findViewById(R.id.tab_switcher_button);\n",
        ),
        (
            "        boolean hideHomeButton = !mIsHomeButtonEnabled || mIsToolbarUiRefactorEnabled;\n",
            "        boolean hideHomeButton = mIsToolbarUiRefactorEnabled;\n",
        ),
        (
            "        if (tabSwitcherButtonCoordinator != null) {\n"
            "            tabSwitcherButtonCoordinator.setHasSpaceToShow(!mIsToolbarUiRefactorEnabled);\n",
            "        if (tabSwitcherButtonCoordinator != null && mHomeButton.getVisibility() != INVISIBLE) {\n"
            "            tabSwitcherButtonCoordinator.setHasSpaceToShow(!mIsToolbarUiRefactorEnabled);\n",
        ),
        (DRAW_TABS, ""),
        (
            "                            TRANSLATION_X,\n                            toolbarButtonTranslationX);\n",
            "                            TRANSLATION_X,\n"
            "                            MathUtils.flipSignIf(-mHomeButton.getWidth() * density, isRtl));\n",
        ),
        (
            "                assumeNonNull(ImageViewCompat.getImageTintList(mHomeButton)),\n",
            "                assumeNonNull(getButtonTintList()),\n",
        ),
        (
            "        mToolbarBackgroundColorForNtp =\n"
            "                ChromeSemanticColorUtils.getHomeSurfaceBackgroundColor(getContext());\n",
            "        mToolbarBackgroundColorForNtp = KiteFloatingBar.horizon(getContext());\n",
        ),
        (
            "        mLocationBarBackgroundColorForNtp =\n                mIsAuroraEnabled\n"
            "                        ? getNtpAuroraLocationBarBackgroundColor(context)\n"
            "                        : getContext().getColor(R.color.home_surface_search_box_background_color);\n",
            "        mLocationBarBackgroundColorForNtp = KiteFloatingBar.addressOnSky(getContext());\n",
        ),
        (
            "        return super.shouldDrawHairline()\n",
            "        return !isBarAtBottom()\n                && super.shouldDrawHairline()\n",
        ),
    ],
}
