JAVA = "java/src/org/chromium/chrome/browser"
HOME = f"chrome/android/{JAVA}"
TOOLBAR = "chrome/browser/ui/android/toolbar"
OMNIBOX = "chrome/browser/ui/android/omnibox/java"
TAB_UI = "chrome/android/features/tab_ui/java"
VERTICAL = f"{TAB_UI}/src/org/chromium/chrome/browser/tasks/tab_management/vertical_tabs"

TOOLBAR_FILES = [
    "drawable/kite_back.xml",
    "drawable/kite_reload_page.xml",
    "drawable/kite_reload_stop.xml",
    "drawable/kite_stop.xml",
    "values/kite_toolbar.xml",
]
HOME_FILES = ["values/kite_tablet.xml"]

PAGE_AND_FRAME = """    private void startKitePage() {
        if (mKitePageFrame != null || !KitePageFrame.fits(getContext())) return;
        mKitePageFrame = new KitePageFrame(getContext());
        addView(
                mKitePageFrame,
                new FrameLayout.LayoutParams(
                        LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        if (mBrowserControlsManager != null) followKiteFullscreen();
        updateKitePage();
    }

    private void followKiteFullscreen() {
        getFullscreenManager()
                .getPersistentFullscreenModeSupplier()
                .addSyncObserver(isFullscreen -> refitKitePage());
    }

    private @Px int kiteGap() {
        return mKitePageFrame == null || isInKiteFullscreen() ? 0 : mKitePageFrame.gap();
    }

    private boolean isInKiteFullscreen() {
        return mBrowserControlsManager != null
                && getFullscreenManager().getPersistentFullscreenMode();
    }

    private void updateKitePage() {
        if (mKitePageFrame == null || mBrowserControlsManager == null) return;
        Tab tab = getCurrentTab();
        mKitePageFrame.setVisibility(isInKiteFullscreen() ? View.GONE : View.VISIBLE);
        mKitePageFrame.setPageTop(mBrowserControlsManager.getContentOffset());
        mKitePageFrame.setPrivate(tab != null && tab.isIncognitoBranded());
    }

    private void refitKitePage() {
        updateKitePage();
        if (mSideUiStateProvider == null) return;
        updateForSideUiSpecs(
                mSideUiStateProvider.getCurrentSideUiSpecs(), /* isLiveResize= */ false);
    }

    private void slideKitePage(SideUiSpecs sideUiSpecs) {
        if (mKitePageFrame == null) return;
        @Px int left = sideUiSpecs.getReservedWidth(AnchorSide.LEFT) + kiteGap();
        if (left < mKitePageFrame.left()) updateWebContentsSize();
        mKitePageFrame.slideTo(left, mLayoutManager::setContentOffsetX);
    }

"""

PILL = """    private @ColorInt int kitePillColour() {
        boolean isNight = isInKiteNight();
        if (isNight && isKiteOled()) return 0xB80C0F1B;
        return isNight || mResourceProvider.isIncognito() ? 0xB8141B3D : 0xB8FBFDFF;
    }

    private @ColorInt int kitePillLine() {
        return isInKiteNight() || mResourceProvider.isIncognito() ? 0x24F5F7FF : 0x140E1A33;
    }

    private boolean isInKiteNight() {
        int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    private static boolean isKiteOled() {
        return ContextUtils.getAppSharedPreferences().getBoolean("kite_oled", false);
    }

    private boolean placeKiteAddress() {
        boolean isTyping = mUrlBar.hasFocus() || mIsReparentedToPopover;
        CharSequence address = TextUtils.isEmpty(mUrlBar.getText()) ? mUrlBar.getHint() : mUrlBar.getText();
        float words =
                address == null || isTyping
                        ? 0f
                        : mUrlBar.getPaint().measureText(address, 0, address.length());
        float start = mStatusView.getLeft() + mStatusView.getPaddingLeft();
        float end = mUrlBar.getLeft() + mUrlBar.getPaddingLeft() + words;
        float room = mUrlBar.getRight() - end;
        float middle = (getWidth() - end - start) / 2f;
        boolean isMirrored = getLayoutDirection() == LAYOUT_DIRECTION_RTL;
        float shift = isTyping || isMirrored ? 0f : Math.max(0f, Math.min(room, middle));
        if (Math.abs(shift - mKiteShift) < 1f) return true;
        mKiteShift = shift;
        boolean isAtOnce = !isLaidOut() || !isTyping;
        for (View part : new View[] {mStatusView, mUrlBar}) {
            part.animate().cancel();
            if (isAtOnce) {
                part.setTranslationX(shift);
            } else {
                part.animate().translationX(shift).setDuration(KITE_SHIFT_MS);
            }
        }
        return true;
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        getViewTreeObserver().addOnPreDrawListener(mKitePlacer);
    }

    @Override
    protected void onDetachedFromWindow() {
        getViewTreeObserver().removeOnPreDrawListener(mKitePlacer);
        super.onDetachedFromWindow();
    }

"""

SIDEBAR_BUTTON = """        <org.chromium.ui.widget.ChromeImageButton
            android:id="@+id/kite_sidebar_button"
            style="@style/ToolbarHoverableButton.AdaptiveDensity"
            android:src="@drawable/kite_sidebar"
            android:contentDescription="@string/kite_show_or_hide_sidebar"
            android:tooltipText="@string/kite_show_or_hide_sidebar"
            app:tint="@color/default_icon_color_tint_list" />

"""

SPLIT_BUTTON = """        <org.chromium.ui.widget.ChromeImageButton
            android:id="@+id/kite_split_button"
            style="@style/ToolbarHoverableButton.AdaptiveDensity"
            android:layout_marginStart="6dp"
            android:src="@drawable/kite_split"
            android:contentDescription="@string/kite_split_view"
            android:tooltipText="@string/kite_split_view"
            app:tint="@color/default_icon_color_tint_list" />

"""

HOME_BUTTON = """        <org.chromium.chrome.browser.toolbar.home_button.HomeButton
            android:id="@+id/home_button"
"""

TABS_BUTTON = """        <org.chromium.chrome.browser.toolbar.top.ToggleTabStackButton
            android:id="@+id/tab_switcher_button"
"""

ROUND_PAGE_INCLUDES = """#include "ui/base/device_form_factor.h"
#include "ui/gfx/geometry/rounded_corners_f.h"
#include "ui/gfx/geometry/size.h"
"""
ROUND_PAGE = """constexpr float kTabletPageCorner = 22.f;

void RoundTabletPage(cc::slim::Layer* page,
                     cc::slim::Layer* window,
                     TabAndroid* tab,
                     float x,
                     float y) {
  if (ui::GetDeviceFormFactor() != ui::DEVICE_FORM_FACTOR_TABLET || !window ||
      !tab || !tab->web_contents() || !tab->web_contents()->GetNativeView()) {
    return;
  }
  const float radius =
      kTabletPageCorner * tab->web_contents()->GetNativeView()->GetDipScale();
  page->SetBounds(gfx::Size(window->bounds().width() - static_cast<int>(x),
                            window->bounds().height() - static_cast<int>(y)));
  page->SetRoundedCorner(gfx::RoundedCornersF(radius, radius, 0.f, 0.f));
}

"""
ROUND_PAGE_CALL = """  RoundTabletPage(content_layer_->layer().get(), layer_->RootLayer(),
                  tab_content_manager_->GetTab(id), x, y);
"""

UPGRADES = {
    "chrome/browser/android/compositor/scene_layer/static_tab_scene_layer.cc": [
        (ROUND_PAGE_INCLUDES, ""),
        (ROUND_PAGE, ""),
        (ROUND_PAGE_CALL, ""),
    ],
    f"{TOOLBAR}/{JAVA}/toolbar/top/ToolbarTablet.java": [
        (
            "    private static int widthOf(View button) {\n"
            "        var place = ",
            "    private static int widthOf(View button) {\n"
            "        if (button.getVisibility() == View.GONE) return 0;\n"
            "        var place = ",
        ),
    ],
}

EDITS = {
    "content/public/common/content_features.cc": [
        (
            "  return base::android::device_info::is_tablet() ||\n"
            "         base::android::device_info::is_desktop();\n",
            "  return false;\n",
        ),
    ],
    f"{HOME}/compositor/CompositorView.java": [
        (
            "    private boolean shouldUseFluidResize() {\n"
            "        return DeviceFormFactor.isNonMultiDisplayContextOnTablet(getContext());\n",
            "    private boolean shouldUseFluidResize() {\n        return false;\n",
        ),
        ("import org.chromium.ui.base.DeviceFormFactor;\n", ""),
    ],
    f"{HOME}/compositor/CompositorViewHolder.java": [
        (
            "import org.chromium.chrome.browser.layouts.EventFilter.EventType;\n",
            "import org.chromium.chrome.browser.kite.KitePageFrame;\n"
            "import org.chromium.chrome.browser.layouts.EventFilter.EventType;\n",
        ),
        (
            "    private @Nullable SideUiStateProvider mSideUiStateProvider;\n",
            "    private @Nullable SideUiStateProvider mSideUiStateProvider;\n"
            "    private @Nullable KitePageFrame mKitePageFrame;\n",
        ),
        (
            "        mSideUiStateProviderSupplier = sideUiStateProviderSupplier;\n",
            "        mSideUiStateProviderSupplier = sideUiStateProviderSupplier;\n"
            "        startKitePage();\n",
        ),
        (
            "            horizontalViewportInsets =\n"
            "                    sideUiLeftMargin + sideUiSpecs.getReservedWidth(AnchorSide.RIGHT);\n"
            "        }\n",
            "            horizontalViewportInsets =\n"
            "                    sideUiLeftMargin + sideUiSpecs.getReservedWidth(AnchorSide.RIGHT);\n"
            "        }\n"
            "        sideUiLeftMargin += kiteGap();\n"
            "        horizontalViewportInsets += 2 * kiteGap();\n",
        ),
        (
            "        int verticalViewportInsets = controlsInsets + webContentsHeightInset;\n",
            "        int verticalViewportInsets = controlsInsets + webContentsHeightInset + kiteGap();\n",
        ),
        (
            "        // #onSideUiSpecsChangeCompleted().\n        repositionTabViewForSideUi(sideUiSpecs);\n",
            "        // #onSideUiSpecsChangeCompleted().\n        repositionTabViewForSideUi(sideUiSpecs);\n"
            "        slideKitePage(sideUiSpecs);\n",
        ),
        (
            "        @Px int leftReservedWidth = sideUiSpecs.getReservedWidth(AnchorSide.LEFT);\n",
            "        @Px int leftReservedWidth = sideUiSpecs.getReservedWidth(AnchorSide.LEFT) + kiteGap();\n",
        ),
        (
            "        layoutParams.rightMargin = sideUiSpecs.getReservedWidth(AnchorSide.RIGHT);\n",
            "        layoutParams.rightMargin =\n"
            "                sideUiSpecs.getReservedWidth(AnchorSide.RIGHT) + kiteGap();\n",
        ),
        (
            "        @Px int leftSideUiWidth = sideUiSpecs.getReservedWidth(AnchorSide.LEFT);\n",
            "        @Px int leftSideUiWidth = sideUiSpecs.getReservedWidth(AnchorSide.LEFT) + kiteGap();\n"
            "        if (mKitePageFrame != null) {\n"
            "            mKitePageFrame.setPageSides(\n"
            "                    leftSideUiWidth,\n"
            "                    sideUiSpecs.getReservedWidth(AnchorSide.RIGHT) + kiteGap());\n"
            "        }\n",
        ),
        (
            "            outRect.left += sideUiSpecs.getReservedWidth(AnchorSide.LEFT);\n"
            "            outRect.right -= sideUiSpecs.getReservedWidth(AnchorSide.RIGHT);\n",
            "            outRect.left += sideUiSpecs.getReservedWidth(AnchorSide.LEFT) + kiteGap();\n"
            "            outRect.right -= sideUiSpecs.getReservedWidth(AnchorSide.RIGHT) + kiteGap();\n",
        ),
        (
            "    private void onViewportChanged() {\n",
            PAGE_AND_FRAME + "    private void onViewportChanged() {\n        updateKitePage();\n",
        ),
        (
            "            if (mTabVisible != null) mTabVisible.removeObserver(mTabObserver);\n",
            "            if (mTabVisible != null) mTabVisible.removeObserver(mTabObserver);\n"
            "            if (mKitePageFrame != null) mKitePageFrame.arrive();\n",
        ),
        (
            "        mTabVisible = tab;\n        mView = newView;\n",
            "        mTabVisible = tab;\n        mView = newView;\n        updateKitePage();\n",
        ),
        (
            "        mBrowserControlsManager = manager;\n        mBrowserControlsManager.addObserver(this);\n",
            "        mBrowserControlsManager = manager;\n        mBrowserControlsManager.addObserver(this);\n"
            "        if (mKitePageFrame != null) followKiteFullscreen();\n",
        ),
    ],
    f"{HOME}/tabbed_mode/TabbedRootUiCoordinator.java": [
        (
            "import org.chromium.chrome.browser.keyboard_accessory.ManualFillingComponent;\n",
            "import org.chromium.chrome.browser.keyboard_accessory.ManualFillingComponent;\n"
            "import org.chromium.chrome.browser.kite.KiteSidebar;\n",
        ),
        (
            "                                    mBackPressManager),\n"
            "                            mIsVerticalTabsActiveSupplier);\n",
            "                                    mBackPressManager),\n"
            "                            mIsVerticalTabsActiveSupplier);\n"
            "            KiteSidebar.start(\n"
            "                    mActivity,\n"
            "                    mTabModelSelectorSupplier.asNonNull().get(),\n"
            "                    mVerticalTabsSideUiCoordinator,\n"
            "                    mBrowserControlsManager.getBrowserVisibilityDelegate());\n",
        ),
    ],
    f"{HOME}/ui/system/StatusBarColorController.java": [
        (
            "        if (mIsTablet) {\n            return mTabStripHiddenOnTablet\n",
            "        Context window = mWindow.getContext();\n"
            "        if (mIsTablet && mAllowToolbarColorOnTablets && KitePageFrame.fits(window)) {\n"
            "            return KiteBackdrop.top(window, mIsIncognitoBranded);\n"
            "        }\n"
            "        if (mIsTablet) {\n            return mTabStripHiddenOnTablet\n",
        ),
        (
            "import org.chromium.chrome.browser.layouts.LayoutManager;\n",
            "import org.chromium.chrome.browser.kite.KitePageFrame;\n"
            "import org.chromium.chrome.browser.layouts.LayoutManager;\n",
        ),
        (
            "import org.chromium.chrome.browser.toolbar.top.TopToolbarCoordinator;\n",
            "import org.chromium.chrome.browser.toolbar.top.KiteBackdrop;\n"
            "import org.chromium.chrome.browser.toolbar.top.TopToolbarCoordinator;\n",
        ),
    ],
    f"{HOME}/tabbed_mode/TabbedNavigationBarColorController.java": [
        (
            "        return ColorUtils.overlayColor(color, mCurrentScrimColor);\n    }\n",
            "        return ColorUtils.overlayColor(onKiteSky(color), mCurrentScrimColor);\n    }\n\n"
            "    private @ColorInt int onKiteSky(@ColorInt int color) {\n"
            "        if (mOverviewMode || mIsInFullscreen || !KitePageFrame.fits(mContext)) return color;\n"
            "        boolean isPrivate =\n"
            "                mTabModelSelector != null && mTabModelSelector.isIncognitoBrandedModelSelected();\n"
            "        return KiteBackdrop.bottom(mContext, isPrivate);\n    }\n",
        ),
        (
            "import org.chromium.chrome.browser.layouts.LayoutManager;\n",
            "import org.chromium.chrome.browser.kite.KitePageFrame;\n"
            "import org.chromium.chrome.browser.layouts.LayoutManager;\n",
        ),
        (
            "import org.chromium.chrome.browser.ui.edge_to_edge.EdgeToEdgeController;\n",
            "import org.chromium.chrome.browser.toolbar.top.KiteBackdrop;\n"
            "import org.chromium.chrome.browser.ui.edge_to_edge.EdgeToEdgeController;\n",
        ),
    ],
    "chrome/android/chrome_java_sources.gni": [
        (
            '  "java/src/org/chromium/chrome/browser/compositor/layouts/Layout.java",\n',
            '  "java/src/org/chromium/chrome/browser/compositor/layouts/Layout.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KitePageFrame.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KiteSidebar.java",\n',
        ),
    ],
    "chrome/android/chrome_java_resources.gni": [
        (
            '  "java/res/values/dimens.xml",\n',
            '  "java/res/values/dimens.xml",\n' + "".join(f'  "java/res/{name}",\n' for name in HOME_FILES),
        ),
    ],
    "chrome/browser/incognito/android/java/src/org/chromium/chrome/browser/incognito/IncognitoUtils.java": [
        (
            "        if (!ChromeFeatureList.sAndroidOpenIncognitoAsWindow.isEnabled()) {\n",
            "        if (!DeviceInfo.isDesktop()\n"
            "                || !ChromeFeatureList.sAndroidOpenIncognitoAsWindow.isEnabled()) {\n",
        ),
    ],
    f"{VERTICAL}/VerticalTabsSideUiCoordinator.java": [
        (
            "        if (isFullscreen || shouldHide) {\n",
            "        boolean isPutAway =\n"
            "                effectiveState == RailCollapseState.COLLAPSED && VerticalTabUtils.isTablet(context);\n"
            "        if (isFullscreen || shouldHide || isPutAway) {\n",
        ),
        (
            "        if (!show\n"
            "                && (currentSpecs == null || currentSpecs.getReservedWidth(getAnchorSide()) == 0)) {\n"
            "            mIsVerticalTabsActiveSupplier.set(false);\n",
            "        if (currentSpecs == null || currentSpecs.getReservedWidth(getAnchorSide()) == 0) {\n"
            "            mIsVerticalTabsActiveSupplier.set(show);\n",
        ),
        (
            "        if (!VerticalTabUtils.isManualResizeEnabled() || mCollapseController.isForcedCollapsed()) {\n",
            "        if (!VerticalTabUtils.isManualResizeEnabled()\n"
            "                || VerticalTabUtils.isTablet(mRootView.getContext())\n"
            "                || mCollapseController.isForcedCollapsed()) {\n",
        ),
        (
            "    /** Toggles the collapse state of the vertical tab rail. */\n",
            "    public boolean canShowRail() {\n"
            "        return !mIsAutoHiddenSupplier.get() && !mCollapseController.isForcedCollapsed();\n"
            "    }\n\n"
            "    /** Toggles the collapse state of the vertical tab rail. */\n",
        ),
    ],
    f"{VERTICAL}/VerticalTabListViewBinder.java": [
        (
            "        int backgroundColor = TabUiThemeUtil.getTabStripBackgroundColor(context, isIncognito);\n",
            "        int backgroundColor =\n"
            "                VerticalTabUtils.isTablet(context)\n"
            "                        ? android.graphics.Color.TRANSPARENT\n"
            "                        : TabUiThemeUtil.getTabStripBackgroundColor(context, isIncognito);\n",
        ),
    ],
    f"{VERTICAL}/VerticalTabListCoordinator.java": [
        (
            "        if (mProfile.shutdownStarted() || IncognitoUtils.shouldOpenIncognitoAsWindow()) {\n",
            "        if (mProfile.shutdownStarted()\n"
            "                || IncognitoUtils.shouldOpenIncognitoAsWindow()\n"
            "                || VerticalTabUtils.isTablet(getView().getContext())) {\n",
        ),
    ],
    f"{VERTICAL}/TabVerticalViewBinder.java": [
        (
            "        view.setSelected(isSelected || isMultiSelected);\n\n",
            "        view.setSelected(isSelected || isMultiSelected);\n"
            "        if (isTablet(view.getContext()) && !view.isPinned()) {\n"
            "            KiteTabsLook.dressRow(view, isIncognito(model), isSelected || isMultiSelected);\n"
            "            updateFaviconImage(model, view);\n"
            "            updateTabAlertIndicatorTint(model, view);\n"
            "            return;\n"
            "        }\n\n",
        ),
        (
            "        view.getTitleView().setTextColor(getTextColor(context, isSelected, isIncognito));\n",
            "        view.getTitleView().setTextColor(getTextColor(context, isSelected, isIncognito));\n"
            "        if (isTablet(context)) {\n"
            "            KiteTabsLook.writeRow(view.getTitleView(), isIncognito, isSelected);\n"
            "        }\n",
        ),
        (
            "import org.chromium.chrome.browser.ui.vertical_tabs.VerticalTabUtils;\n",
            "import org.chromium.chrome.browser.toolbar.top.KiteTabsLook;\n"
            "import org.chromium.chrome.browser.ui.vertical_tabs.VerticalTabUtils;\n",
        ),
    ],
    f"{TAB_UI}/src/org/chromium/chrome/browser/tasks/tab_management/TabListMediator.java": [
        (
            "    private String getTabTitleOrUrl(Tab tab) {\n        String title = tab.getTitle();\n",
            "    private String getTabTitleOrUrl(Tab tab) {\n        String title = tab.getTitle();\n"
            "        if (title.startsWith(\"chrome-native://newtab\")) {\n"
            "            return mActivity.getString(R.string.new_tab_title);\n"
            "        }\n",
        ),
        (
            "        if (TextUtils.isEmpty(title)) {\n            String url = tab.getUrl().getSpec();\n",
            "        if (TextUtils.isEmpty(title)) {\n            String url = tab.getUrl().getSpec();\n"
            "            if (url.startsWith(\"chrome-native://newtab\")) {\n"
            "                return mActivity.getString(R.string.new_tab_title);\n"
            "            }\n",
        ),
    ],
    f"{TAB_UI}/res/values/dimens.xml": [
        ('<dimen name="vertical_tab_item_height_tablet">36dp<', '<dimen name="vertical_tab_item_height_tablet">44dp<'),
        ('<dimen name="vertical_tab_item_padding_vertical_tablet">2dp<', '<dimen name="vertical_tab_item_padding_vertical_tablet">0dp<'),
        ('<dimen name="vertical_tab_item_touch_target_inset_tablet">2dp<', '<dimen name="vertical_tab_item_touch_target_inset_tablet">0dp<'),
        ('<dimen name="vertical_tab_item_margin_bottom_tablet">0dp<', '<dimen name="vertical_tab_item_margin_bottom_tablet">4dp<'),
        ('<dimen name="vertical_tab_item_corner_radius">8dp<', '<dimen name="vertical_tab_item_corner_radius">14dp<'),
        ('<dimen name="vertical_tab_item_padding_horizontal">8dp<', '<dimen name="vertical_tab_item_padding_horizontal">12dp<'),
        ('<dimen name="vertical_tab_item_favicon_margin_end">8dp<', '<dimen name="vertical_tab_item_favicon_margin_end">10dp<'),
        ('<dimen name="vertical_tabs_new_tab_button_margin_top">8dp<', '<dimen name="vertical_tabs_new_tab_button_margin_top">0dp<'),
    ],
    f"{TOOLBAR}/BUILD.gn": [
        (
            '    "java/src/org/chromium/chrome/browser/toolbar/top/ToolbarTablet.java",\n',
            '    "java/src/org/chromium/chrome/browser/toolbar/top/KiteBackdrop.java",\n'
            '    "java/src/org/chromium/chrome/browser/toolbar/top/KiteSwitch.java",\n'
            '    "java/src/org/chromium/chrome/browser/toolbar/top/ToolbarTablet.java",\n',
        ),
        (
            '    "java/res/layout/toolbar_tablet.xml",\n',
            '    "java/res/layout/toolbar_tablet.xml",\n' + "".join(f'    "java/res/{name}",\n' for name in TOOLBAR_FILES),
        ),
    ],
    f"{TOOLBAR}/java/res/layout/toolbar_tablet.xml": [
        (HOME_BUTTON, SIDEBAR_BUTTON + HOME_BUTTON),
        (TABS_BUTTON, SPLIT_BUTTON + TABS_BUTTON),
        ('            android:src="@drawable/btn_back"\n', '            android:src="@drawable/kite_back"\n'),
        (
            '            android:src="@drawable/btn_reload_stop"\n',
            '            android:layout_marginEnd="6dp"\n            android:src="@drawable/kite_reload_stop"\n',
        ),
    ],
    f"{TOOLBAR}/{JAVA}/toolbar/top/ToolbarTablet.java": [
        (
            "    private boolean mShowingFusebox;\n",
            "    private boolean mShowingFusebox;\n"
            "    private ImageButton mKiteSidebarButton;\n"
            "    private ImageButton mKiteSplitButton;\n",
        ),
        (
            "        mTtcButton = findViewById(R.id.ttc_toolbar_button);\n",
            "        mTtcButton = findViewById(R.id.ttc_toolbar_button);\n"
            "        mKiteSidebarButton = findViewById(R.id.kite_sidebar_button);\n"
            "        mKiteSplitButton = findViewById(R.id.kite_split_button);\n",
        ),
        (
            "        ImageViewCompat.setImageTintList(mHomeButton, activityFocusTint);\n",
            "        ImageViewCompat.setImageTintList(mHomeButton, activityFocusTint);\n"
            "        ImageViewCompat.setImageTintList(mKiteSidebarButton, activityFocusTint);\n"
            "        ImageViewCompat.setImageTintList(mKiteSplitButton, activityFocusTint);\n",
        ),
        (
            "        setBackgroundColor(color);\n"
            "        mFixedHeightBackground.setBackgroundColor(color);\n",
            "        if (!mShowingFusebox) showKiteSky(this);\n"
            "        showKiteSky(mFixedHeightBackground);\n",
        ),
        (
            "        notifyToolbarColorChanged(color);\n    }\n",
            "        notifyToolbarColorChanged(KiteBackdrop.top(getContext(), isInKitePrivate()));\n    }\n\n"
            "    private boolean isInKitePrivate() {\n"
            "        return mThemeColorProvider != null && isIncognitoBranded();\n    }\n\n"
            "    private void showKiteSky(View view) {\n"
            "        view.setBackground(new KiteBackdrop(view, isInKitePrivate()));\n    }\n",
        ),
        (
            "            mIsIncognitoBranded = incognitoBranded;\n",
            "            mIsIncognitoBranded = incognitoBranded;\n"
            "            onThemeColorChanged(mThemeColorProvider.getThemeColor(), false);\n",
        ),
        (
            "        mHomeButton.setBackgroundResource(toolbarIconRippleId);\n",
            "        mHomeButton.setBackgroundResource(toolbarIconRippleId);\n"
            "        mKiteSidebarButton.setBackgroundResource(toolbarIconRippleId);\n"
            "        mKiteSplitButton.setBackgroundResource(toolbarIconRippleId);\n",
        ),
        (
            "        mHomeButton.setVisibility(homeButtonEnabled ? VISIBLE : GONE);\n",
            "        mHomeButton.setVisibility(GONE);\n",
        ),
        (
            "        return lp != null ? lp.leftMargin + lp.rightMargin : 0;\n    }\n",
            "        int margins = lp != null ? lp.leftMargin + lp.rightMargin : 0;\n"
            "        return margins + widthOf(mKiteSidebarButton) + widthOf(mKiteSplitButton);\n    }\n\n"
            "    private static int widthOf(View button) {\n"
            "        if (button.getVisibility() == View.GONE) return 0;\n"
            "        var place = (MarginLayoutParams) button.getLayoutParams();\n"
            "        return place.leftMargin + place.width + place.rightMargin;\n    }\n",
        ),
        (
            "            availableWidthDp -=\n"
            "                    widthConsumer.updateVisibility(\n"
            "                            availableWidthDp, widthMeasureSpec, heightMeasureSpec);\n",
            "            availableWidthDp -=\n"
            "                    widthConsumer.updateVisibility(\n"
            "                            isLeftOut(toolbarComponentId) ? 0 : availableWidthDp,\n"
            "                            widthMeasureSpec,\n"
            "                            heightMeasureSpec);\n",
        ),
        (
            "    @Override\n    public void updateMenuButtonVisibility() {\n",
            "    private static boolean isLeftOut(@ToolbarComponentId int part) {\n"
            "        return part == ToolbarComponentId.HOME\n"
            "                || part == ToolbarComponentId.FORWARD\n"
            "                || part == ToolbarComponentId.TAB_SWITCHER\n"
            "                || part == ToolbarComponentId.ADAPTIVE_BUTTON\n"
            "                || part == ToolbarComponentId.INCOGNITO_INDICATOR\n"
            "                || part == ToolbarComponentId.SIGNIN_BUTTON\n"
            "                || part == ToolbarComponentId.OMNIBOX_BOOKMARK\n"
            "                || part == ToolbarComponentId.OMNIBOX_INSTALL\n"
            "                || part == ToolbarComponentId.OMNIBOX_LENS\n"
            "                || part == ToolbarComponentId.OMNIBOX_MIC;\n    }\n\n"
            "    @Override\n    public void updateMenuButtonVisibility() {\n",
        ),
        (
            "        return super.shouldDrawHairline() && !mShowingFusebox;\n",
            "        return false;\n",
        ),
        (
            "            setBackgroundColor(\n"
            "                    mThemeColorProvider == null\n"
            "                            ? SemanticColorUtils.getDefaultBgColor(getContext())\n"
            "                            : mThemeColorProvider.getThemeColor());\n",
            "            showKiteSky(this);\n",
        ),
    ],
    f"{OMNIBOX}/res/values/dimens.xml": [
        ('<dimen name="tablet_toolbar_start_padding">4dp<', '<dimen name="tablet_toolbar_start_padding">12dp<'),
    ],
    "components/browser_ui/widget/android/java/res/values/dimens.xml": [
        ('<dimen name="modern_toolbar_tablet_background_size">48dp<', '<dimen name="modern_toolbar_tablet_background_size">46dp<'),
        ('<dimen name="modern_toolbar_background_vertical_offset">4dp<', '<dimen name="modern_toolbar_background_vertical_offset">0dp<'),
    ],
    f"{OMNIBOX}/src/org/chromium/chrome/browser/omnibox/LocationBarTablet.java": [
        (
            "        @Px float strokeWidth = resources.getDimension(R.dimen.fusebox_glif_stroke_width);\n",
            "        @Px float strokeWidth = resources.getDisplayMetrics().density;\n",
        ),
        (
            "        mLocationBarBackground.setInsets(0, verticalInset, 0, verticalInset);\n",
            "        mLocationBarBackground.setInsets(0, verticalInset, 0, verticalInset);\n"
            "        mLocationBarBackground.setHairlineBehavior(HairlineBehavior.SOLID);\n",
        ),
        (
            "        mLocationBarBackground.setHairlineBehavior(\n"
            "                showFocusRing ? HairlineBehavior.SOLID : HairlineBehavior.NONE);\n",
            "        mLocationBarBackground.setHairlineBehavior(HairlineBehavior.SOLID);\n",
        ),
        (
            "            @ColorInt int color = mLocationBarDataProvider.getPrimaryColor();\n"
            "            @ColorInt\n            int textBoxColor =\n"
            "                    ThemeUtils.getTextBoxColorForToolbarBackgroundInNonNativePage(\n"
            "                            context,\n                            color,\n"
            "                            mResourceProvider.isIncognito(),\n"
            "                            /* isCustomTab= */ false);\n"
            "            mLocationBarBackground.setBackgroundColor(textBoxColor);\n",
            "            mLocationBarBackground.setBackgroundColor(kitePillColour());\n"
            "            mLocationBarBackground.setStandbyColor(kitePillLine());\n",
        ),
        (
            "    private void updateBackgroundColor() {\n        Context context = getContext();\n",
            PILL + "    private void updateBackgroundColor() {\n",
        ),
        (
            "        mBookmarkButton.setVisibility(showBookmarkButton ? View.VISIBLE : View.GONE);\n",
            "        mBookmarkButton.setVisibility(View.GONE);\n",
        ),
        (
            "        if (selectedTarget == null) return false;\n",
            "        if (selectedTarget == null) {\n"
            "            if (mUrlBar.hasFocus()) return false;\n"
            "            event.setLocation(1f, mUrlBar.getHeight() / 2f);\n"
            "            return mUrlBar.dispatchTouchEvent(event);\n"
            "        }\n",
        ),
        (
            "    private boolean mStartGlifOnNextLayout;\n",
            "    private boolean mStartGlifOnNextLayout;\n"
            "    private static final int KITE_SHIFT_MS = 220;\n"
            "    private final ViewTreeObserver.OnPreDrawListener mKitePlacer = this::placeKiteAddress;\n"
            "    private float mKiteShift;\n",
        ),
        (
            "import android.content.res.Resources;\n",
            "import android.content.res.Configuration;\nimport android.content.res.Resources;\n",
        ),
        (
            "import android.util.AttributeSet;\n",
            "import android.text.TextUtils;\nimport android.util.AttributeSet;\n",
        ),
        (
            "import android.view.ViewOutlineProvider;\n",
            "import android.view.ViewOutlineProvider;\nimport android.view.ViewTreeObserver;\n",
        ),
        (
            "import org.chromium.build.annotations.Initializer;\n",
            "import org.chromium.base.ContextUtils;\nimport org.chromium.build.annotations.Initializer;\n",
        ),
    ],
}
