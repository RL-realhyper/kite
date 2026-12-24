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
        String name = tile.getTitle();
        Bitmap icon =
                name.isEmpty()
                        ? mIconGenerator.generateIconForUrl(tile.getUrl())
                        : mIconGenerator.generateIconForText(
                                name.substring(0, name.offsetByCodePoints(0, 1))
                                        .toUpperCase(java.util.Locale.getDefault()));
        tile.setIcon(new BitmapDrawable(mContext.getResources(), icon));
        tile.setIconTint(
                android.content.res.ColorStateList.valueOf(
                        mContext.getColor(R.color.kite_welcome_accent)));
"""

OLD_LETTER = """        mIconGenerator.setBackgroundColor(android.graphics.Color.TRANSPARENT);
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
    f"{HOME}/tabbed_mode/TabbedNavigationBarColorController.java": [
        (
            "    private @ColorInt int getNavigationBarColor(boolean forceDarkNavigationBar) {\n"
            "        if (mOverviewMode && mOverviewColorSupplier.get() != null) {\n"
            "            return mOverviewColorSupplier.get();\n"
            "        } else if (useBottomAttachedUiColor()) {\n"
            "            return mBottomAttachedUiColor;\n",
            "    private @ColorInt int getNavigationBarColor(boolean forceDarkNavigationBar) {\n"
            "        if (mOverviewMode && mOverviewColorSupplier.get() != null) {\n"
            "            return mOverviewColorSupplier.get();\n"
            "        } else if (useBottomAttachedUiColor()) {\n"
            "            return org.chromium.chrome.browser.ntp.KiteSky.below(\n"
            "                    mContext, mActiveTab, mBottomAttachedUiColor);\n",
        ),
        (
            "        } else if (!forceShowDivider && useBottomAttachedUiColor()) {\n"
            "            return mBottomAttachedUiColor;\n",
            "        } else if (!forceShowDivider && useBottomAttachedUiColor()) {\n"
            "            return org.chromium.chrome.browser.ntp.KiteSky.below(\n"
            "                    mContext, mActiveTab, mBottomAttachedUiColor);\n",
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
            "        if (width > 0) {\n"
            "            setMeasuredDimension(width, KiteTileGrid.measure(this, width));\n"
            "            return;\n        }\n",
        ),
        (
            "        super.onLayout(changed, left, top, right, bottom);\n",
            "        KiteTileGrid.layout(this, right - left);\n",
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

APP_MENU = "chrome/browser/ui/android/appmenu"
MENU_JAVA = f"{APP_MENU}/java/src/org/chromium/chrome/browser/ui/appmenu"
MENU_CODE = f"{APP_MENU}/internal/java/src/org/chromium/chrome/browser/ui/appmenu"

OLD_TILES = """    default boolean isKiteTile(int id) {
        return false;
    }
"""

MENU_LOOK = """    default @Nullable KiteMenuLook kiteMenuLook() {
        return null;
    }

    interface KiteMenuLook {
        int[] quickButtons();

        int[] tiles();

        int[] rows();

        int icon(int id);

        int font();

        String more();

        int moreIcon();

        @Nullable String title(int id, boolean chosen);

        @Nullable String note(int id);

        boolean isOn(int id);

        boolean isPrivate();
    }
"""

OLD_TILE_LIST = """    @Override
    public boolean isKiteTile(int id) {
        return id == R.id.new_tab_menu_id
                || id == R.id.new_incognito_tab_menu_id
                || id == R.id.kite_shield_id
                || id == R.id.quick_delete_menu_id;
    }

"""

UPDATE_ONLY_WHEN_READY = "        if (org.chromium.chrome.browser.kite.KiteBridge.hasUpdate()) {\n"
UPDATE_ROW = """        if (!DeviceFormFactor.isNonMultiDisplayContextOnTablet(mContext)
                || org.chromium.chrome.browser.kite.KiteBridge.hasUpdate()) {
"""

VPN_ITEM = """        modelList.add(
                buildKitePageItem(R.id.kite_vpn_id, R.string.kite_vpn, R.drawable.kite_vpn));
"""
YOURS_ITEM = """        modelList.add(
                buildKitePageItem(
                        R.id.kite_yours_id, R.string.kite_yours, R.drawable.kite_yours));
"""

SETTINGS_TAP = "        if (id == R.id.preferences_id) {\n            if (shouldOpenSettingsInTab()) {\n"
KITE_SETTINGS_TAP = """        if (id == R.id.preferences_id && !getCurrentTabModel().isIncognito()) {
            org.chromium.chrome.browser.kite.KitePages.openSettings(getCurrentTabCreator());
            return true;
        }

"""

GET_BUNDLE = "    @Override\n    public void loadingStateChanged(boolean isLoading) {\n"
KITE_LOOK = """    @Override
    public @Nullable KiteMenuLook kiteMenuLook() {
        return new org.chromium.chrome.browser.kite.KiteMenuPlan(mContext);
    }

"""

UPGRADES = {
    "chrome/browser/ui/android/bars_common/java/src/org/chromium/chrome/browser/ui/android/bars_common/TabSwitcherDrawable.java": [
        (
            "Typeface.create(context.getResources().getFont(R.font.kite_ui), 700, false)",
            "Typeface.create(\n"
            "                        org.chromium.ui.util.KitePage.letters(context),\n"
            "                        700,\n"
            "                        false)",
        ),
    ],
    "chrome/android/chrome_java_sources.gni": [
        (
            '  "java/src/org/chromium/chrome/browser/kite/KiteBridge.java",\n  "java/src/org/chromium/chrome/browser/kite/KiteNearby.java",\n',
            '  "java/src/org/chromium/chrome/browser/kite/KiteBridge.java",\n  "java/src/org/chromium/chrome/browser/kite/KiteMenuPlan.java",\n  "java/src/org/chromium/chrome/browser/kite/KiteNearby.java",\n',
        ),
    ],
    f"{HOME}/suggestions/tile/TileRenderer.java": [(OLD_LETTER, KITE_LETTER)],
    f"{MENU_JAVA}/AppMenuPropertiesDelegate.java": [(OLD_TILES, MENU_LOOK)],
    f"{MENU_CODE}/AppMenuHandlerImpl.java": [
        ("                        mDelegate::isKiteTile,\n", "                        mDelegate.kiteMenuLook(),\n"),
    ],
    f"{HOME}/tabbed_mode/TabbedAppMenuPropertiesDelegate.java": [
        (OLD_TILE_LIST, ""),
        (UPDATE_ROW, UPDATE_ONLY_WHEN_READY),
        (VPN_ITEM + "    }\n", VPN_ITEM + YOURS_ITEM + "    }\n"),
    ],
}

EDITS |= {
    f"{HOME}/app/ChromeActivity.java": [(SETTINGS_TAP, KITE_SETTINGS_TAP + SETTINGS_TAP)],
    f"{HOME}/app/appmenu/AppMenuPropertiesDelegateImpl.java": [(GET_BUNDLE, KITE_LOOK + GET_BUNDLE)],
}

HUB = "chrome/browser/hub/internal"
HUB_FILES = "android/java/src/org/chromium/chrome/browser/hub"
HUB_JAVA = f"{HUB}/{HUB_FILES}"
TAB_UI = "chrome/android/features/tab_ui/java"
TAB_CARDS = f"{TAB_UI}/src/org/chromium/chrome/browser/tasks/tab_management"
LOOK = "org.chromium.chrome.browser.toolbar.top.KiteTabsLook"

TABS_TITLE = """        <TextView
          android:id="@id/kite_tabs_title"
          android:layout_width="wrap_content"
          android:layout_height="match_parent"
          android:accessibilityHeading="true"
          android:autoSizeMaxTextSize="32sp"
          android:autoSizeMinTextSize="16sp"
          android:autoSizeTextType="uniform"
          android:ellipsize="end"
          android:fontFamily="@font/kite_title"
          android:gravity="center_vertical"
          android:maxLines="1"
          android:visibility="gone" />
"""
BACK_BUTTON = """        <org.chromium.ui.widget.ChromeImageButton
          android:id="@+id/toolbar_back_button"
"""

SWITCH_PLACE = """                FrameLayout.LayoutParams params =
                        (FrameLayout.LayoutParams) mPaneSwitcherCard.getLayoutParams();
                params.gravity = Gravity.CENTER;
                params.height =
                        resources.getDimensionPixelSize(R.dimen.hub_pane_switcher_card_height);
                mPaneSwitcherCard.setLayoutParams(params);
"""
KITE_SWITCH_PLACE = """                KiteTabsBar.placeSwitch(
                        this,
                        mPaneSwitcherCard,
                        resources.getDimensionPixelSize(R.dimen.hub_pane_switcher_card_height));
"""

CARD_COLOUR = """                TabCardThemeUtil.getCardViewBackgroundColor(
                        cardView.getContext(), isIncognito, isSelected, colorId);
"""
KITE_CARD_COLOUR = f"""                colorId == null
                        ? {LOOK}.card(
                                cardView.getContext(), isIncognito)
                        : TabCardThemeUtil.getCardViewBackgroundColor(
                                cardView.getContext(), isIncognito, false, colorId);
"""

CARD_FOREGROUND = """            contentView.setForeground(
                    AppCompatResources.getDrawable(contentView.getContext(), focusRingRes));
"""
KITE_CARD_FOREGROUND = f"""            contentView.setForeground(
                    {LOOK}.cardOutline(
                            contentView.getContext(),
                            isIncognito,
                            isSelected,
                            AppCompatResources.getDrawable(
                                    contentView.getContext(), focusRingRes)));
"""

TOP = 'app:layout_constraintTop_toTopOf="@id/card_view"'
BOTTOM = 'app:layout_constraintBottom_toBottomOf="@id/card_view"'
UNDER_TITLE = 'app:layout_constraintTop_toBottomOf="@id/tab_title"'
ABOVE_TITLE = 'app:layout_constraintBottom_toTopOf="@id/tab_title"'


def card_part(before, old, after, new):
    return (before + old + after, before + new + after)


CARD_SIZES = [
    ("tab_grid_card_header_height", 40, 42),
    ("tab_grid_card_thumbnail_corner_radius_top", 12, 24),
    ("tab_grid_card_thumbnail_corner_radius_bottom", 20, 0),
]

EDITS |= {
    f"{HUB}/BUILD.gn": [
        (
            f'    "{HUB_FILES}/PaneBackStackHandler.java",\n',
            f'    "{HUB_FILES}/KiteTabsBar.java",\n'
            f'    "{HUB_FILES}/KiteTabsDock.java",\n'
            f'    "{HUB_FILES}/PaneBackStackHandler.java",\n',
        ),
        (
            f'    "{HUB_FILES}/PaneBackStackHandler.java",\n',
            f'    "{HUB_FILES}/PaneBackStackHandler.java",\n'
            f'    "{HUB_FILES}/KiteTabsSwitch.java",\n',
        ),
        (
            '    "android/res/values/ids.xml",\n',
            '    "android/res/values/ids.xml",\n    "android/res/values/kite_tabs.xml",\n',
        ),
    ],
    "chrome/browser/ui/android/toolbar/BUILD.gn": [
        (
            '    "java/src/org/chromium/chrome/browser/toolbar/top/ToolbarSnapshotDifference.java",\n',
            '    "java/src/org/chromium/chrome/browser/toolbar/top/KiteTabsLook.java",\n'
            '    "java/src/org/chromium/chrome/browser/toolbar/top/ToolbarSnapshotDifference.java",\n',
        ),
    ],
    f"{HUB}/android/res/layout/hub_toolbar_layout.xml": [(BACK_BUTTON, TABS_TITLE + BACK_BUTTON)],
    f"{HUB}/android/res/drawable/hub_pane_switcher_background.xml": [('android:radius="16dp"', 'android:radius="24dp"')],
    f"{HUB}/android/res/values/dimens.xml": [
        ('<dimen name="hub_pane_switcher_tab_radius">12dp<', '<dimen name="hub_pane_switcher_tab_radius">20dp<'),
    ],
    f"{HUB_JAVA}/HubToolbarView.java": [
        (SWITCH_PLACE, KITE_SWITCH_PLACE),
        (
            "        mCachedButtonDataList = buttonDataList;\n",
            "        mCachedButtonDataList = buttonDataList;\n"
            "        KiteTabsBar.showTitle(this, buttonDataList, selectedIndex);\n",
        ),
        (
            "    void setPaneSwitcherIndex(int index) {\n",
            "    void setPaneSwitcherIndex(int index) {\n"
            "        KiteTabsBar.showTitle(this, mCachedButtonDataList, index);\n",
        ),
        (
            "                            mMenuButton.setImageTintList(iconColor);\n",
            "                            mMenuButton.setImageTintList(iconColor);\n"
            "                            KiteTabsBar.colourTitle(this, interpolatedColor);\n",
        ),
        (
            "        mMenuButtonWrapper.setVisibility(visible ? View.VISIBLE : View.GONE);\n",
            "        boolean isShown = visible && !KiteTabsBar.isPhone(getContext());\n"
            "        mMenuButtonWrapper.setVisibility(isShown ? View.VISIBLE : View.GONE);\n",
        ),
        (
            "        mSearchLoupeView.setVisibility(visible ? View.VISIBLE : View.GONE);\n",
            "        boolean isShown = visible && !KiteTabsBar.isPhone(getContext());\n"
            "        mSearchLoupeView.setVisibility(isShown ? View.VISIBLE : View.GONE);\n",
        ),
    ],
    f"{HUB_JAVA}/HubBottomToolbarDelegateFactory.java": [
        (
            "        // Upstream default: bottom bar support depends on feature state.\n",
            "        if (context instanceof android.app.Activity activity && KiteTabsBar.isPhone(context)) {\n"
            "            return new KiteTabsDock(activity);\n        }\n"
            "        // Upstream default: bottom bar support depends on feature state.\n",
        ),
    ],
    f"{HUB_JAVA}/HubCoordinator.java": [
        (
            "        NonNullObservableSupplier<Boolean> bottomToolbarVisibilitySupplier =\n",
            "        if (bottomToolbarDelegate instanceof KiteTabsDock dock) {\n"
            "            dock.whenDone(this::onToolbarCloseButtonPressed);\n        }\n"
            "        NonNullObservableSupplier<Boolean> bottomToolbarVisibilitySupplier =\n",
        ),
    ],
    f"{HUB_JAVA}/HubColors.java": [
        (
            "            case HubColorScheme.DEFAULT -> SemanticColorUtils.getDefaultBgColor(context);\n"
            "            case HubColorScheme.INCOGNITO ->\n"
            "                    ContextCompat.getColor(context, R.color.default_bg_color_dark);\n",
            f"            case HubColorScheme.DEFAULT -> {LOOK}.sky(context, false);\n"
            f"            case HubColorScheme.INCOGNITO -> {LOOK}.sky(context, true);\n",
        ),
        (
            "            case HubColorScheme.DEFAULT -> SemanticColorUtils.getColorSurfaceBright(context);\n"
            "            case HubColorScheme.INCOGNITO ->\n"
            "                    ContextCompat.getColor(context, R.color.pane_switcher_selected_tab_incognito);\n",
            f"            case HubColorScheme.DEFAULT -> {LOOK}.card(context, false);\n"
            f"            case HubColorScheme.INCOGNITO -> {LOOK}.card(context, true);\n",
        ),
        (
            "            case HubColorScheme.DEFAULT -> SemanticColorUtils.getColorSurfaceContainer(context);\n"
            "            case HubColorScheme.INCOGNITO ->\n"
            "                    ContextCompat.getColor(context, R.color.pane_switcher_background_incognito);\n",
            f"            case HubColorScheme.DEFAULT -> {LOOK}.paneSwitch(context, false);\n"
            f"            case HubColorScheme.INCOGNITO -> {LOOK}.paneSwitch(context, true);\n",
        ),
    ],
    "chrome/browser/hub/android/java/src/org/chromium/chrome/browser/hub/HubUtils.java": [
        ("        return screenWidthDp >= DeviceFormFactor.MINIMUM_TABLET_WIDTH_DP;\n", "        return true;\n"),
        ("import org.chromium.ui.base.DeviceFormFactor;\n", ""),
    ],
    "chrome/browser/tab_ui/android/java/res/values/dimens.xml": [
        ('<dimen name="tab_grid_card_thumbnail_margin">4dp<', '<dimen name="tab_grid_card_thumbnail_margin">0dp<'),
    ],
    "chrome/browser/tab_ui/android/java/src/org/chromium/chrome/browser/tab_ui/MultiThumbnailCardProvider.java": [
        (
            "                    res.getDimension(R.dimen.tab_grid_card_thumbnail_margin) / 2;\n",
            "                    2 * res.getDisplayMetrics().density;\n",
        ),
    ],
    f"{TAB_UI}/res/values/dimens.xml": [
        (f'<dimen name="{name}">{old}dp<', f'<dimen name="{name}">{new}dp<') for name, old, new in CARD_SIZES
    ],
    f"{TAB_CARDS}/TabGridViewBinder.java": [
        (CARD_COLOUR, KITE_CARD_COLOUR),
        (
            "                        titleView.getContext(), isIncognito, isSelected, colorId));\n",
            "                        titleView.getContext(), isIncognito, false, colorId));\n",
        ),
        (
            "        thumbnail.updateThumbnailPlaceholder(isIncognito, isSelected, colorId);\n",
            "        thumbnail.updateThumbnailPlaceholder(isIncognito, false, colorId);\n",
        ),
        (
            "                        alertIndicator.getContext(), isIncognito, isSelected));\n",
            "                        alertIndicator.getContext(), isIncognito, false));\n",
        ),
        (CARD_FOREGROUND, KITE_CARD_FOREGROUND),
        (
            "            boolean isSelected = model.get(TabProperties.IS_SELECTED);\n"
            "            boolean isIncognito = model.get(TabProperties.IS_INCOGNITO);\n",
            "            boolean isSelected = false;\n"
            "            boolean isIncognito = model.get(TabProperties.IS_INCOGNITO);\n",
        ),
        (
            "        final boolean isSelected = model.get(TabProperties.IS_SELECTED);\n",
            "        final boolean isSelected = false;\n",
        ),
    ],
    f"{TAB_UI}/res/layout/tab_grid_card_item_layout.xml": [
        card_part('          android:importantForAccessibility="no"\n          ', TOP, '\n          app:layout_constraintStart_toStartOf="@id/card_view" />\n', BOTTOM),
        card_part("          ", TOP, '\n          app:layout_constraintStart_toEndOf="@id/tab_favicon"\n', BOTTOM),
        card_part("          ", TOP, '\n          app:layout_constraintStart_toEndOf="@id/tab_group_color_view_container"\n', BOTTOM),
        (
            f"          {UNDER_TITLE}\n          {BOTTOM}\n",
            f"          {TOP}\n          {ABOVE_TITLE}\n",
        ),
        card_part('          android:id="@+id/price_info_box_outer"\n          ', UNDER_TITLE, "\n", TOP),
        card_part('          android:layout_alignParentBottom="true"\n          ', BOTTOM, "\n", ABOVE_TITLE),
        card_part(
            '            android:padding="@dimen/tab_list_card_action_button_padding"\n            ',
            'app:layout_constraintTop_toTopOf="parent"',
            "\n",
            'app:layout_constraintBottom_toBottomOf="parent"',
        ),
    ],
}

PRIVATE_SIDE = f"{TAB_CARDS}/IncognitoTabSwitcherPane.java"
SWITCHER_FILES = "//chrome/android/features/tab_ui/java/src/org/chromium/chrome/browser/tasks/tab_management"

EDITS |= {
    "chrome/android/features/tab_ui/tab_management_java_sources.gni": [
        (
            f'  "{SWITCHER_FILES}/IphMessageService.java",\n',
            f'  "{SWITCHER_FILES}/IphMessageService.java",\n'
            f'  "{SWITCHER_FILES}/KiteNoPrivateTabs.java",\n'
            f'  "{SWITCHER_FILES}/KitePrivateSide.java",\n',
        ),
    ],
    PRIVATE_SIDE: [
        (
            "                public void wasFirstTabCreated() {\n"
            "                    mReferenceButtonDataSupplier.set(mReferenceButtonData);\n"
            "                }\n",
            "                public void wasFirstTabCreated() {}\n",
        ),
        (
            "    private final ResourceButtonData mReferenceButtonData;\n",
            "    private final Callback<Integer> mOnPrivateTabs = this::showPrivateTabs;\n"
            "    private int mPrivateTabs;\n",
        ),
        (
            """        // TODO(crbug.com/40946413): Update this string to not be an a11y string and it should
        // probably
        // just say "Incognito".
        mReferenceButtonData =
                new ResourceButtonData(
                        R.string.accessibility_tab_switcher_incognito_stack,
                        R.string.accessibility_tab_switcher_incognito_stack,
                        R.drawable.ic_incognito);
""",
            "        mReferenceButtonDataSupplier.set(new KitePrivateSide(0));\n",
        ),
        (
            "            incognitoTabModel.removeObserver(mTabModelObserver);\n",
            "            incognitoTabModel.removeObserver(mTabModelObserver);\n"
            "            incognitoTabModel.getTabCountSupplier().removeObserver(mOnPrivateTabs);\n",
        ),
        (
            "        if (incognitoTabModel.getCount() > 0) {\n"
            "            mIncognitoTabModelObserver.wasFirstTabCreated();\n        }\n",
            "        incognitoTabModel\n                .getTabCountSupplier()\n"
            "                .addSyncObserverAndPostIfNonNull(mOnPrivateTabs);\n",
        ),
        (
            "        return mReferenceButtonDataSupplier.get() != null;\n",
            "        return mPrivateTabs > 0;\n",
        ),
        (
            "        @Nullable TabSwitcherPaneCoordinator coordinator = getTabSwitcherPaneCoordinator();\n"
            "        if (coordinator == null) return;\n",
            "        KiteNoPrivateTabs.update(getRootView(), mIncognitoTabModelSupplier.get().getCount());\n"
            "        @Nullable TabSwitcherPaneCoordinator coordinator = getTabSwitcherPaneCoordinator();\n"
            "        if (coordinator == null) return;\n",
        ),
        (
            "    private void clearReferenceButtonAndFocusTabSwitcher() {\n"
            "        mReferenceButtonDataSupplier.set(null);\n",
            "    private void showPrivateTabs(int tabs) {\n"
            "        mPrivateTabs = tabs;\n"
            "        mReferenceButtonDataSupplier.set(new KitePrivateSide(tabs));\n"
            "        if (tabs > 0) KiteNoPrivateTabs.update(getRootView(), tabs);\n    }\n\n"
            "    private void clearReferenceButtonAndFocusTabSwitcher() {\n",
        ),
    ],
    f"{HOME}/hub/HubProvider.java": [
        (
            "                    if (selector.isIncognitoSelected() == isIncognito) return;\n",
            "                    if (selector.isIncognitoSelected() == isIncognito) return;\n"
            "                    if (isIncognito && selector.getModel(true).getCount() == 0) return;\n",
        ),
    ],
    f"{HOME}/ChromeTabbedActivity.java": [
        (
            "            builder.registerPane(\n"
            "                    PaneId.TAB_GROUPS, LazyOneshotSupplier.fromSupplier(this::createTabGroupsPane));\n",
            "            if (DeviceFormFactor.isNonMultiDisplayContextOnTablet(this)) {\n"
            "                builder.registerPane(\n"
            "                        PaneId.TAB_GROUPS,\n"
            "                        LazyOneshotSupplier.fromSupplier(this::createTabGroupsPane));\n"
            "            }\n",
        ),
    ],
}

LATER_FONT = '    <item name="android:fontFamily">%s</item>\n'
MATERIAL_FONTS = "".join(
    f'  <string name="m3_ref_typeface_{kind}_{weight}" translatable="false">@font/{font}</string>\n'
    for kind in ("brand", "plain")
    for weight, font in (("medium", "kite_ui_medium"), ("regular", "kite_ui"))
)
SAME_HEIGHT = '        <item name="android:elegantTextHeight">false</item>\n'
THEME_FONT = '        <item name="default%sFontFamily">%s</item>\n'
ANDROID_FONTS = THEME_FONT % ("", "sans-serif") + THEME_FONT % ("Medium", "sans-serif-medium")
OUR_FONTS = THEME_FONT % ("", "@font/kite_ui") + THEME_FONT % ("Medium", "@font/kite_ui_medium")
FONT_OVERLAY = '    <style name="ThemeOverlay.BrowserUI.DefaultFontFamilyThemeOverlay" parent="">\n'
PLAIN_TEXT = """    <style name="TextAppearance.KitePlain" parent="android:TextAppearance.Material">
        <item name="android:fontFamily">@font/kite_ui</item>
    </style>

"""
BARS = "chrome/browser/ui/android/bars_common/java/src/org/chromium/chrome/browser/ui/android/bars_common"

EDITS |= {
    "chrome/android/java/res_overlay/values-v33/styles.xml": [
        (LATER_FONT % "?attr/defaultFontFamily", LATER_FONT % "@font/kite_ui"),
        (LATER_FONT % "?attr/defaultMediumFontFamily", LATER_FONT % "@font/kite_ui_medium"),
        ("</resources>\n", MATERIAL_FONTS + "</resources>\n"),
    ],
    "components/browser_ui/theme/android/templates/res/values/themes.xml": [
        (
            SAME_HEIGHT + ANDROID_FONTS,
            SAME_HEIGHT
            + OUR_FONTS
            + '        <item name="android:textAppearance">@style/TextAppearance.KitePlain</item>\n',
        ),
        (FONT_OVERLAY + ANDROID_FONTS, FONT_OVERLAY + OUR_FONTS),
    ],
    "ui/android/java/res/values/styles.xml": [
        ("    <!-- Base Text Styles -->\n", PLAIN_TEXT + "    <!-- Base Text Styles -->\n"),
    ],
    f"{BARS}/TabSwitcherDrawable.java": [
        (
            'Typeface.create("google-sans-medium", Typeface.BOLD)',
            "Typeface.create(\n"
            "                        org.chromium.ui.util.KitePage.letters(context),\n"
            "                        700,\n"
            "                        false)",
        ),
    ],
}

FIELD = "chrome/browser/ui/android/omnibox/java/src/org/chromium/chrome/browser/omnibox"
ONLY_NEW_BAR = """        // Only apply centering if the experimental flag is enabled.
        if (!isToolbarUiRefactorEnabled()) {
            return false;
        }
"""
HINT_IN_MIDDLE = """        if (!isToolbarUiRefactorEnabled()) {
            return shouldCenterHint();
        }
"""
SHOULD_CENTER = """    /** Returns whether the URL and status should be centered. */
    private boolean shouldCenterUrlAndStatus() {
"""
SHOULD_CENTER_HINT = """    private boolean shouldCenterHint() {
        return mUrlBar != null
                && mLocationBarDataProvider != null
                && !mUrlBar.hasFocus()
                && !mUrlBarLaidOutAtFocusedWidth
                && android.text.TextUtils.isEmpty(mUrlBar.getText())
                && OmniboxUrlUtils.isNtpUrl(mLocationBarDataProvider.getCurrentGurl());
    }

"""

EDITS |= {
    f"{FIELD}/LocationBarPhone.java": [
        (
            "    private @FuseboxState int mFuseboxState = FuseboxState.DISABLED;\n",
            "    private @FuseboxState int mFuseboxState = FuseboxState.DISABLED;\n"
            "    private static final float CLOSER_TO_ICON_DP = 14f;\n    private boolean mWasCentered;\n",
        ),
        (
            "        super.onFinishInflate();\n\n        if (isToolbarUiRefactorEnabled()) {\n            setClickable(true);\n",
            "        super.onFinishInflate();\n        setClickable(true);\n        setLongClickable(true);\n\n"
            "        if (isToolbarUiRefactorEnabled()) {\n            setClickable(true);\n",
        ),
        (
            "        if (isToolbarUiRefactorEnabled()) {\n            mUrlObserver =\n",
            "        if (mUrlObserver == null) {\n            mUrlObserver =\n",
        ),
        (
            "            if (isToolbarUiRefactorEnabled() || wasCentering) {\n"
            "                updateUrlBarWidth(widthMeasureSpec, heightMeasureSpec);\n            }\n",
            "            if (isToolbarUiRefactorEnabled() || mIsCenteringApplied || mWasCentered) {\n"
            "                updateUrlBarWidth(widthMeasureSpec, heightMeasureSpec);\n"
            "                mWasCentered = mIsCenteringApplied;\n            }\n",
        ),
        ("            boolean wasCentering = mIsCenteringApplied;\n", ""),
        (
            "        if (shouldCenter) {\n            // Constrain the chain to the parent edges to center it globally.\n",
            "        if (shouldCenter) {\n"
            "            float closer = CLOSER_TO_ICON_DP * getResources().getDisplayMetrics().density;\n"
            "            mUrlBar.setTranslationX(getLayoutDirection() == LAYOUT_DIRECTION_RTL ? closer : -closer);\n"
            "            // Constrain the chain to the parent edges to center it globally.\n",
        ),
        (
            "        } else {\n            // Restore original constraints to fill space between barriers.\n",
            "        } else {\n            mUrlBar.setTranslationX(0f);\n"
            "            // Restore original constraints to fill space between barriers.\n",
        ),
        (ONLY_NEW_BAR, HINT_IN_MIDDLE),
        (SHOULD_CENTER, SHOULD_CENTER_HINT + SHOULD_CENTER),
    ],
    f"{FIELD}/UrlBarViewBinder.java": [
        (
            "        } else if (propertyKey == UrlBarProperties.HINT_TEXT) {\n            view.setHint(getHintForModelState(model));\n",
            "        } else if (propertyKey == UrlBarProperties.HINT_TEXT) {\n            view.setHint(getHintForModelState(model));\n"
            "            view.requestLayout();\n",
        ),
    ],
}

EDITS |= {
    f"{FIELD}/LocationBarMediator.java": [
        (
            "import org.chromium.components.browser_ui.widget.gesture.BackPressHandler;\n",
            "import org.chromium.components.browser_ui.widget.gesture.BackPressHandler;\n"
            "import org.chromium.components.embedder_support.util.UrlConstants;\n",
        ),
        (
            "        boolean isNtp = tab != null && OmniboxUrlUtils.isNtpUrl(tab.getUrl());\n        boolean shouldShowWarning =\n",
            "        boolean isNtp = tab != null && OmniboxUrlUtils.isNtpUrl(tab.getUrl());\n"
            "        String scheme = tab == null ? \"\" : tab.getUrl().getScheme();\n"
            "        boolean isOwnPage =\n"
            "                UrlConstants.CHROME_SCHEME.equals(scheme)\n"
            "                        || UrlConstants.CHROME_NATIVE_SCHEME.equals(scheme);\n"
            "        boolean shouldShowWarning =\n",
        ),
        (
            "                        && !isNtp\n                        && !mUrlHasFocus;\n",
            "                        && !isNtp\n                        && !isOwnPage\n                        && !mUrlHasFocus;\n",
        ),
    ],
}
