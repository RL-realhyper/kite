JAVA = "java/src/org/chromium/chrome/browser"
HOME = f"chrome/android/{JAVA}"
APP_MENU = "chrome/browser/ui/android/appmenu/internal/java"
TILES = f"{HOME}/suggestions/tile/MostVisitedTilesLayout.java"
MENU_HANDLER = f"{APP_MENU}/src/org/chromium/chrome/browser/ui/appmenu/AppMenuHandlerImpl.java"
MENU_LOOK = f"chrome/browser/ui/android/appmenu/{JAVA}/ui/appmenu/AppMenuPropertiesDelegate.java"

PHONE_GRID = """        int width = MeasureSpec.getSize(widthMeasureSpec);
        if (!mIsLff && width > 0) {
            setMeasuredDimension(width, KiteTileGrid.measure(this, width));
            return;
        }
        if (mIsLff) updateEdgeMarginLff(width);
"""
GRID = """        int width = MeasureSpec.getSize(widthMeasureSpec);
        if (width > 0) {
            setMeasuredDimension(width, KiteTileGrid.measure(this, width));
            return;
        }
"""
PHONE_PLACES = """        if (mIsLff) {
            super.onLayout(changed, left, top, right, bottom);
        } else {
            KiteTileGrid.layout(this, right - left);
        }
"""
PLACES = "        KiteTileGrid.layout(this, right - left);\n"

PHONE_MENU = "        if (KiteMenuSheet.fits(mContext)) return showKiteMenu();\n"
MENU = """        if (KiteMenuSheet.fits(mContext, mDelegate.kiteMenuLook())) {
            return showKiteMenu();
        }
"""

UPGRADES = {
    TILES: [(PHONE_GRID, GRID), (PHONE_PLACES, PLACES)],
    MENU_HANDLER: [(PHONE_MENU, MENU)],
    MENU_LOOK: [
        (
            "        boolean isOn(int id);\n    }\n",
            "        boolean isOn(int id);\n\n        boolean isPrivate();\n    }\n",
        ),
    ],
}

MENU_WINDOW = """    <style name="KiteMenuWindow" parent="@android:style/Theme.DeviceDefault.Dialog.NoActionBar">
        <item name="android:backgroundDimEnabled">false</item>
        <item name="android:windowAnimationStyle">@null</item>
        <item name="android:windowIsFloating">true</item>
        <item name="android:windowIsTranslucent">true</item>
    </style>
"""

PAGE_WIDTH = "chrome/browser/feed/android/java/src/org/chromium/chrome/browser/feed/FeedStreamViewResizerUtils.java"
NARROW_PAGE = """        if (DeviceFormFactor.isNonMultiDisplayContextOnTablet(uiConfig.getContext())
                && uiConfig.getCurrentDisplayStyle().isWide()) {
            return computePaddingWide(activity, uiConfig, view, minWidePaddingPixels);
        }
"""
WHOLE_PAGE = """        if (DeviceFormFactor.isNonMultiDisplayContextOnTablet(uiConfig.getContext())) {
            boolean isUndoneByHeader =
                    FeatureList.isNativeInitialized()
                            && ChromeFeatureList.isEnabled(ChromeFeatureList.FEED_CONTAINMENT);
            return isUndoneByHeader ? -getFeedNtpCompensationMargin(res, uiConfig) : 0;
        }
"""

PAGE_HEIGHT = """    @Override
    protected int getSuggestedMinimumHeight() {
        return Math.max(super.getSuggestedMinimumHeight(), KiteHomeHeader.roomOnPage(this));
    }

"""

EDITS = {
    f"{APP_MENU}/res/values/dimens.xml": [("</resources>", MENU_WINDOW + "</resources>")],
    PAGE_WIDTH: [(NARROW_PAGE, WHOLE_PAGE)],
    f"{HOME}/ntp/NewTabPageLayout.java": [
        ("    private void initializeSiteSectionView() {\n", PAGE_HEIGHT + "    private void initializeSiteSectionView() {\n"),
    ],
    f"{HOME}/tabbed_mode/TabbedAppMenuPropertiesDelegate.java": [
        (
            "        if (mIsTablet) {\n            boolean widthOnTabletBelowMinimum =\n",
            "        if (mIsTablet && kiteMenuLook() == null) {\n            boolean widthOnTabletBelowMinimum =\n",
        ),
    ],
}
