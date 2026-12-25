import re
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import android_glass
import android_home
import android_lists
import android_panel
import android_phone
import android_polish
import android_quiet
import android_settings
import android_tablet
from kite_font import FONT_SHA256, FONT_URL, fetch_font
from textfiles import read, write

PARTS = (android_phone, android_glass, android_home, android_tablet, android_lists, android_settings, android_quiet, android_polish, android_panel)
PALETTE_FILE = "ui/android/java/res/values/color_palette.xml"
ADDRESS_BAR_FILE = "chrome/browser/ui/android/toolbar/java/src/org/chromium/chrome/browser/toolbar/settings/AddressBarPreference.java"
TOP_DEFAULT = """    private static final @ToolbarPositionAndSource int DEFAULT_POSITION_AND_SOURCE =
            ToolbarPositionAndSource.TOP_SETTINGS;"""
BOTTOM_DEFAULT = """    private static final @ToolbarPositionAndSource int DEFAULT_POSITION_AND_SOURCE =
            ToolbarPositionAndSource.BOTTOM_SETTINGS;"""

SEEDS = {
    "primary": ("#2F6BFF", 1.0),
    "secondary": ("#6FB1FF", 0.45),
    "tertiary": ("#F3A6C8", 0.8),
    "neutral": ("#2F6BFF", 0.06),
    "neutral_variant": ("#2F6BFF", 0.12),
}
PHOTO = re.compile(r"file: '([\w-]+)', page: '[\w-]+', by: '([^'\"]+)'")
ENTRY = re.compile(r'(<color name="baseline_(primary|secondary|tertiary|neutral_variant|neutral)_(\d+)(?:_alpha_(\d+))?"[^>]*>)#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})(</color>)')

SURFACES = {
    "surface_light": "#FBFDFF",
    "surface_container_low_light": "#F5F9FF",
    "surface_container_light": "#EEF5FF",
    "surface_container_high_light": "#E4EFFF",
    "surface_container_highest_light": "#D8E7FD",
    "surface_dim_light": "#CADDF6",
    "surface_dark": "#070B1C",
    "surface_container_low_dark": "#0C1129",
    "surface_container_dark": "#121939",
    "surface_container_high_dark": "#182149",
    "surface_container_highest_dark": "#202B5A",
    "surface_bright_dark": "#27336A",
    "surface_tint_dark": "#9CC4FF",
}


CHROME_JAVA = "chrome/android/java/src/org/chromium/chrome/browser"
FLAGS_JAVA = "chrome/browser/flags/android/java/src/org/chromium/chrome/browser/flags/ChromeFeatureList.java"
FEED_JAVA = "chrome/android/feed/core/java/src/org/chromium/chrome/browser/feed/FeedSurfaceCoordinator.java"
HOME_LAYOUT = "chrome/android/java/res/layout/new_tab_page_layout.xml"

MENU_DRAWINGS = [
    "drawable/kite_bookmarks.xml",
    "drawable/kite_desktop.xml",
    "drawable/kite_downloads.xml",
    "drawable/kite_find.xml",
    "drawable/kite_forward.xml",
    "drawable/kite_help.xml",
    "drawable/kite_history.xml",
    "drawable/kite_home.xml",
    "drawable/kite_info.xml",
    "drawable/kite_lock.xml",
    "drawable/kite_language.xml",
    "drawable/kite_more.xml",
    "drawable/kite_plus.xml",
    "drawable/kite_print.xml",
    "drawable/kite_private.xml",
    "drawable/kite_reader.xml",
    "drawable/kite_recent.xml",
    "drawable/kite_reload.xml",
    "drawable/kite_save.xml",
    "drawable/kite_settings.xml",
    "drawable/kite_share.xml",
    "drawable/kite_trash.xml",
    "drawable/kite_yours.xml",
    "drawable/kite_zoom.xml",
]

KITE_RESOURCES = [
    "drawable/kite_block.xml",
    "drawable/kite_camera.xml",
    "drawable/kite_containers.xml",
    "drawable/kite_flying.xml",
    "drawable/kite_shield.xml",
    "drawable/kite_sync.xml",
    "drawable/kite_update.xml",
    "drawable/kite_vpn.xml",
    "drawable/kite_workspaces.xml",
    "font/kite_display.ttf",
    "values-night/kite_colors.xml",
    "values/kite_colors.xml",
    "values/kite_values.xml",
]

TRANSLATE_DRAWING = "java/res/drawable/message_translate_compact.xml"

MENU = "chrome/browser/ui/android/appmenu"
MENU_JAVA = f"{MENU}/internal/java/src/org/chromium/chrome/browser/ui/appmenu"
TABBED_MENU = f"{CHROME_JAVA}/tabbed_mode/TabbedAppMenuPropertiesDelegate.java"
WIDGET_RES = "components/browser_ui/widget/android/java/res"
UI_RES = "ui/android/java/res"
APP_ICONS = [f"chrome/android/java/res_base/drawable/{name}.xml" for name in ("ic_launcher", "ic_launcher_round")]
KITE_ICON = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/layered_app_icon_background"/>
    <foreground android:drawable="@mipmap/layered_app_icon"/>
    <monochrome android:drawable="@drawable/themed_app_icon"/>
</adaptive-icon>
"""
FONT_FAMILY = '        <item name="android:fontFamily">%s</item>\n'

OMNIBOX = "chrome/browser/ui/android/omnibox"
OMNIBOX_JAVA = f"{OMNIBOX}/java/src/org/chromium/chrome/browser/omnibox"
TOOLBAR = "chrome/browser/ui/android/toolbar"
TOOLBAR_JAVA = f"{TOOLBAR}/java/src/org/chromium/chrome/browser/toolbar/top"

NIGHT_MODE = "chrome/browser/ui/android/night_mode"
NIGHT_MODE_JAVA = f"{NIGHT_MODE}/java/src/org/chromium/chrome/browser/night_mode"

HUB = "chrome/browser/hub/internal"
HUB_JAVA = f"{HUB}/android/java/src/org/chromium/chrome/browser/hub"
TAB_CARDS = android_phone.TAB_CARDS
KITE_JAVA = {
    "KiteBackdrop.java": TOOLBAR_JAVA,
    "KiteBlockedLine.java": f"{CHROME_JAVA}/ntp",
    "KiteBridge.java": f"{CHROME_JAVA}/kite",
    "KiteContinueCard.java": f"{CHROME_JAVA}/ntp",
    "KiteDailyPhoto.java": f"{CHROME_JAVA}/ntp",
    "KiteFloatingBar.java": TOOLBAR_JAVA,
    "KiteGlass.java": f"{CHROME_JAVA}/ntp",
    "KiteHomeHeader.java": f"{CHROME_JAVA}/ntp",
    "KiteLook.java": NIGHT_MODE_JAVA,
    "KiteMenuPlan.java": f"{CHROME_JAVA}/kite",
    "KiteMenuSheet.java": MENU_JAVA,
    "KiteNearby.java": f"{CHROME_JAVA}/kite",
    "KiteNoPrivateTabs.java": TAB_CARDS,
    "KitePage.java": "ui/android/java/src/org/chromium/ui/util",
    "KitePageFrame.java": f"{CHROME_JAVA}/kite",
    "KitePages.java": f"{CHROME_JAVA}/kite",
    "KitePrivateSide.java": TAB_CARDS,
    "KiteScrollPill.java": f"{CHROME_JAVA}/kite",
    "KiteSettings.java": f"{CHROME_JAVA}/kite",
    "KiteShield.java": f"{CHROME_JAVA}/kite",
    "KiteShieldBadge.java": OMNIBOX_JAVA,
    "KiteSidebar.java": f"{CHROME_JAVA}/kite",
    "KiteSky.java": f"{CHROME_JAVA}/ntp",
    "KiteSwitch.java": TOOLBAR_JAVA,
    "KiteTabsBar.java": HUB_JAVA,
    "KiteTabsDock.java": HUB_JAVA,
    "KiteTabsLook.java": TOOLBAR_JAVA,
    "KiteTabsSwitch.java": HUB_JAVA,
    "KiteTileGrid.java": f"{CHROME_JAVA}/suggestions/tile",
    "KiteUpdater.java": f"{CHROME_JAVA}/kite",
    "KiteVault.java": f"{CHROME_JAVA}/kite",
    "KiteWelcome.java": f"{CHROME_JAVA}/ntp",
}

KITE_FONTS = ["kite_title.ttf", "kite_ui.xml", "kite_ui_medium.xml", "kite_ui_variable.ttf"]

BLOCKED_LINE = """    <org.chromium.chrome.browser.ntp.KiteBlockedLine
        android:layout_width="match_parent"
        android:layout_height="wrap_content" />

"""

SPACER = "    <!-- Spacer for when there is no search provider logo. -->\n"

SHOW_MENU = """        assert !(isByPermanentButton && startDragging);

        mModelList = mDelegate.getMenuItems();
"""

KITE_SHOW_MENU = """        assert !(isByPermanentButton && startDragging);

        if (KiteMenuSheet.fits(mContext, mDelegate.kiteMenuLook())) {
            return showKiteMenu();
        }

        mModelList = mDelegate.getMenuItems();
"""

MENU_DISMISSED = """    @Override
    public void appMenuDismissed() {
"""

KITE_MENU = """    private boolean showKiteMenu() {
        mWindowAndroid.getKeyboardDelegate().hideKeyboard(mDecorView);
        KiteMenuSheet sheet =
                new KiteMenuSheet(
                        mContext,
                        mDelegate.getMenuItems(),
                        mDelegate.kiteMenuLook(),
                        this::chooseInKiteMenu);
        sheet.setOnDismissListener(
                dialog -> {
                    mKiteMenu = null;
                    mDelegate.onMenuDismissed();
                    onMenuVisibilityChanged(false);
                });
        mKiteMenu = sheet;
        sheet.show();
        onMenuVisibilityChanged(true);
        clearMenuHighlight();
        mDelegate.onMenuShown();
        return true;
    }

    private void chooseInKiteMenu(PropertyModel model) {
        Bundle bundle = mDelegate.getBundleForMenuItem(model);
        hideAppMenu();
        mAppMenuDelegate.onOptionsItemSelected(
                model.get(AppMenuItemProperties.MENU_ITEM_ID), bundle, null);
    }

"""

DYNAMIC_COLOURS = """            if (!maybeApplyCustomizedColors()) {
                DynamicColors.applyToActivityIfAvailable(this);
            }
"""

RECENT_TABS_ITEM = """        if (mHistoryItemBuilder.shouldShowRecentTabsItem()) {
            modelList.add(mHistoryItemBuilder.buildRecentTabsItem(shouldShowIconBeforeItem));
        }

"""

KITE_PAGE_ITEMS = """    private void addKitePages(MVCListAdapter.ModelList modelList) {
        modelList.add(
                buildKitePageItem(
                        R.id.kite_workspaces_id,
                        R.string.kite_workspaces,
                        R.drawable.kite_workspaces));
        modelList.add(
                buildKitePageItem(
                        R.id.kite_containers_id,
                        R.string.kite_containers,
                        R.drawable.kite_containers));
        modelList.add(
                buildKitePageItem(R.id.kite_sync_id, R.string.kite_sync, R.drawable.kite_sync));
        modelList.add(
                buildKitePageItem(R.id.kite_vpn_id, R.string.kite_vpn, R.drawable.kite_vpn));
        modelList.add(
                buildKitePageItem(
                        R.id.kite_yours_id, R.string.kite_yours, R.drawable.kite_yours));
    }

    private ListItem buildKiteUpdateItem() {
        return buildKitePageItem(
                R.id.kite_update_id, R.string.kite_update, R.drawable.kite_update);
    }

    private ListItem buildBlockElementItem() {
        return buildKitePageItem(
                R.id.kite_block_element_id, R.string.kite_block_element, R.drawable.kite_block);
    }

    private ListItem buildScreenshotItem() {
        return buildKitePageItem(
                R.id.kite_screenshot_id, R.string.kite_screenshot, R.drawable.kite_camera);
    }

    private ListItem buildKitePageItem(int id, int title, int icon) {
        return new ListItem(
                AppMenuHandler.AppMenuItemType.STANDARD,
                AppMenuItemUtils.buildModelForStandardMenuItem(
                        mContext,
                        getAppMenuItemTheme(),
                        id,
                        title,
                        shouldShowIconBeforeItem() ? icon : Resources.ID_NULL,
                        isMenuIconAtStart()));
    }

"""

MENU_EDITS = {
    f"{MENU_JAVA}/AppMenuHandlerImpl.java": [
        (SHOW_MENU, KITE_SHOW_MENU),
        (MENU_DISMISSED, KITE_MENU + MENU_DISMISSED),
        (
            "    private @Nullable AppMenu mAppMenu;\n",
            "    private @Nullable KiteMenuSheet mKiteMenu;\n    private @Nullable AppMenu mAppMenu;\n",
        ),
        (
            "        return mAppMenu != null && mAppMenu.isShowing();\n",
            "        return mKiteMenu != null || (mAppMenu != null && mAppMenu.isShowing());\n",
        ),
        (
            "    public void hideAppMenu() {\n",
            "    public void hideAppMenu() {\n        if (mKiteMenu != null) mKiteMenu.dismiss();\n",
        ),
        ("import android.graphics.Rect;\n", "import android.graphics.Rect;\nimport android.os.Bundle;\n"),
    ],
    f"{MENU}/internal/BUILD.gn": [
        (
            '    "java/src/org/chromium/chrome/browser/ui/appmenu/DividerLineMenuItemViewBinder.java",\n',
            '    "java/src/org/chromium/chrome/browser/ui/appmenu/DividerLineMenuItemViewBinder.java",\n'
            '    "java/src/org/chromium/chrome/browser/ui/appmenu/KiteMenuSheet.java",\n',
        ),
        (
            '    ":java_resources",\n    "//base:base_java",\n',
            '    ":java_resources",\n    "//base:base_java",\n    "//base:supplier_java",\n',
        ),
    ],
    f"{MENU}/java/src/org/chromium/chrome/browser/ui/appmenu/AppMenuPropertiesDelegate.java": [
        (
            "    boolean shouldKeepMenuBelowTopControls();\n",
            "    boolean shouldKeepMenuBelowTopControls();\n\n" + android_phone.MENU_LOOK,
        ),
    ],
    TABBED_MENU: [
        (
            "        mUpdateMenuItemVisible = shouldShowUpdateMenuItem();\n",
            android_phone.UPDATE_ONLY_WHEN_READY
            + "            modelList.add(buildKiteUpdateItem());\n        }\n"
            "        if (KiteShield.protects(currentTab)) {\n"
            "            modelList.add(KiteShield.menuItem(mContext, assumeNonNull(currentTab)));\n        }\n\n"
            "        mUpdateMenuItemVisible = shouldShowUpdateMenuItem();\n",
        ),
        (
            RECENT_TABS_ITEM,
            RECENT_TABS_ITEM
            + "        if (!isIncognitoShowing()) addKitePages(modelList);\n"
            + "        if (KiteShield.protects(currentTab)) {\n"
            + "            modelList.add(buildScreenshotItem());\n"
            + "            modelList.add(buildBlockElementItem());\n        }\n\n",
        ),
        ("    private ListItem buildHomepageItem() {\n", KITE_PAGE_ITEMS + "    private ListItem buildHomepageItem() {\n"),
        (
            "import org.chromium.chrome.browser.app.appmenu.AppMenuItemUtils;\n",
            "import org.chromium.chrome.browser.app.appmenu.AppMenuItemUtils;\n"
            "import org.chromium.chrome.browser.kite.KiteShield;\n",
        ),
    ],
    f"{CHROME_JAVA}/app/ChromeActivity.java": [
        (
            "        if (id == R.id.reload_menu_id) {\n",
            "        if (org.chromium.chrome.browser.kite.KitePages.open(\n                id, currentTab, getCurrentTabCreator())) {\n"
            "            return true;\n        }\n\n"
            "        if (id == R.id.kite_shield_id) {\n"
            "            org.chromium.chrome.browser.kite.KiteShield.toggle(currentTab);\n"
            "            return true;\n        }\n\n"
            "        if (id == R.id.reload_menu_id) {\n",
        ),
    ],
    f"{CHROME_JAVA}/ChromeBaseAppCompatActivity.java": [
        (DYNAMIC_COLOURS, "            maybeApplyCustomizedColors();\n"),
        (
            "    protected void applySingleThemeOverlay(int themeOverlay) {\n",
            "    private void applyKiteTheme() {\n"
            "        if (org.chromium.chrome.browser.night_mode.KiteLook.isOled()) {\n"
            "            applySingleThemeOverlay(R.style.ThemeOverlay_Kite_Oled);\n        }\n    }\n\n"
            "    protected void applySingleThemeOverlay(int themeOverlay) {\n",
        ),
        (
            "        if (StyleUtils.shouldApplyDesktopDensity()) {\n",
            "        applyKiteTheme();\n\n        if (StyleUtils.shouldApplyDesktopDensity()) {\n",
        ),
    ],
}

BADGE = """    <org.chromium.chrome.browser.omnibox.KiteShieldBadge
        android:id="@+id/kite_shield_badge"
        android:layout_width="wrap_content"
        android:layout_height="?attr/locationBarActionButtonHeight"
        app:layout_constraintTop_toTopOf="parent"
        app:layout_constraintBottom_toBottomOf="parent"
        app:layout_constraintEnd_toStartOf="@id/install_button"/>

"""

BADGE_EDITS = {
    f"{OMNIBOX}/java/res/layout/url_action_container.xml": [
        (
            '        app:layout_constraintBottom_toBottomOf="parent"\n'
            '        app:layout_constraintEnd_toStartOf="@id/install_button"/>\n\n',
            '        app:layout_constraintBottom_toBottomOf="parent"\n'
            '        app:layout_constraintEnd_toStartOf="@+id/kite_shield_badge"/>\n\n' + BADGE,
        ),
        (
            '"omnibox_chip_container,fusebox_activation_chip,composeplate_button,install_button,delete_button,mic_button,margin_spacer"',
            '"omnibox_chip_container,kite_shield_badge,fusebox_activation_chip,composeplate_button,install_button,delete_button,mic_button,margin_spacer"',
        ),
        (
            '"omnibox_chip_container,fusebox_activation_chip,composeplate_button,install_button,delete_button,margin_spacer"',
            '"omnibox_chip_container,kite_shield_badge,fusebox_activation_chip,composeplate_button,install_button,delete_button,margin_spacer"',
        ),
    ],
    f"{OMNIBOX}/BUILD.gn": [
        (
            '    "java/src/org/chromium/chrome/browser/omnibox/KeyboardHideHelper.java",\n',
            '    "java/src/org/chromium/chrome/browser/omnibox/KeyboardHideHelper.java",\n'
            '    "java/src/org/chromium/chrome/browser/omnibox/KiteShieldBadge.java",\n',
        ),
    ],
    f"{OMNIBOX_JAVA}/LocationBarLayout.java": [
        (
            "    protected final View mFocusThief;\n",
            "    protected final View mFocusThief;\n    protected final @Nullable KiteShieldBadge mShieldBadge;\n",
        ),
        (
            "        mFocusThief = findViewById(R.id.focus_thief);\n",
            "        mFocusThief = findViewById(R.id.focus_thief);\n"
            "        mShieldBadge = findViewById(R.id.kite_shield_badge);\n",
        ),
        (
            "        mLocationBarDataProvider = locationBarDataProvider;\n",
            "        mLocationBarDataProvider = locationBarDataProvider;\n"
            "        if (mShieldBadge != null) mShieldBadge.follow(locationBarDataProvider);\n",
        ),
        (
            "    void destroy() {\n",
            "    void destroy() {\n        if (mShieldBadge != null) mShieldBadge.stopFollowing();\n",
        ),
    ],
    f"{OMNIBOX_JAVA}/LocationBarPhone.java": [
        (
            "            int buttonSpace = Math.max(backButtonWidth, optButtonWidth);\n",
            "            int badgeWidth =\n"
            "                    mShieldBadge != null\n"
            "                            ? getMeasuredWidthWithMargins(mShieldBadge, heightMeasureSpec)\n"
            "                            : 0;\n"
            "            int buttonSpace =\n"
            "                    Math.max(backButtonWidth, Math.max(optButtonWidth, badgeWidth));\n",
        ),
    ],
    "chrome/android/BUILD.gn": [
        (
            '      "java/src/org/chromium/chrome/browser/announcement/AnnouncementNotificationManager.java",\n',
            '      "java/src/org/chromium/chrome/browser/announcement/AnnouncementNotificationManager.java",\n'
            '      "java/src/org/chromium/chrome/browser/kite/KiteBridge.java",\n',
        ),
    ],
}

FLOATING_BAR_EDITS = {
    f"{TOOLBAR}/BUILD.gn": [
        (
            '    "java/src/org/chromium/chrome/browser/toolbar/top/ToolbarPhone.java",\n',
            '    "java/src/org/chromium/chrome/browser/toolbar/top/KiteFloatingBar.java",\n'
            '    "java/src/org/chromium/chrome/browser/toolbar/top/ToolbarPhone.java",\n',
        ),
    ],
    f"{TOOLBAR_JAVA}/ToolbarPhone.java": [
        (
            "    protected ColorDrawable mToolbarBackground;\n",
            "    protected ColorDrawable mToolbarBackground;\n"
            "    private final KiteFloatingBar mFloatingBar = new KiteFloatingBar(getContext());\n",
        ),
        (
            "    @Override\n    protected void dispatchDraw(Canvas canvas) {\n",
            """    private boolean isFloatingBarShown() {
        return mLocationBarBackground != null
                && !isInTabSwitcherMode()
                && !isLocationBarShownInNtp()
                && mVisualState != VisualState.NEW_TAB_NORMAL;
    }

    private boolean isBarAtBottom() {
        return mBrowserControlsStateProvider != null
                && mBrowserControlsStateProvider.getControlsPosition() == ControlsPosition.BOTTOM;
    }

""" + android_glass.BAR + """            mFloatingBar.drawAroundEverything(
                    canvas, getWidth(), getHeight(), mToolbarBackground.getColor(), visibility);
            return;
        }
        for (View buttons :
                new View[] {mHomeButton, mToolbarBackButton, mToolbarButtonsContainer}) {
            mFloatingBar.drawAroundButtons(
                    canvas,
                    buttons,
                    getWidth(),
                    mLocationBarBackgroundBounds.top,
                    mLocationBarBackgroundBounds.bottom,
                    mCurrentLocationBarColor,
                    visibility);
        }
    }

    @Override
    protected void dispatchDraw(Canvas canvas) {
""",
        ),
        (
            "            drawWithoutBackground(canvas);\n        } else {\n            super.dispatchDraw(canvas);\n",
            "            drawWithoutBackground(canvas);\n        } else {\n"
            "            if (isFloatingBarShown()) drawFloatingBar(canvas);\n"
            "            super.dispatchDraw(canvas);\n",
        ),
        (
            "        canvas.clipRect(mBackgroundOverlayBounds);\n\n        if (mHomeButton.getVisibility() != GONE) {\n",
            """        canvas.clipRect(mBackgroundOverlayBounds);

        if (isFloatingBarShown()) {
""" + android_glass.PICTURE + """                mLocationBarBackground.setBounds(mLocationBarBackgroundBounds);
                mLocationBarBackground.draw(canvas);
            }
        }

        if (mHomeButton.getVisibility() != GONE) {
""",
        ),
    ],
}

SHAPE_EDITS = {
    f"{WIDGET_RES}/values/dimens.xml": [
        (f'<dimen name="{name}">{old}dp<', f'<dimen name="{name}">{new}dp<')
        for name, old, new in (
            ("bottom_sheet_corner_radius", 16, 28),
            ("card_rounded_corner_radius", 16, 22),
            ("dialog_corner_radius", 24, 28),
            ("settings_item_rounded_corner_radius_default", 16, 22),
        )
    ],
    "chrome/browser/ui/messages/android/java/res/values/dimens.xml": [
        ('<dimen name="snackbar_rounded_corner_radius">16dp<', '<dimen name="snackbar_rounded_corner_radius">24dp<'),
    ],
    "components/messages/android/internal/java/res/values/dimens.xml": [
        ('<dimen name="message_banner_radius">12dp<', '<dimen name="message_banner_radius">24dp<'),
    ],
    f"{WIDGET_RES}/drawable/tile_view_icon_background_modern.xml": [
        ('  android:shape="oval">\n', '  android:shape="rectangle">\n  <corners android:radius="18dp"/>\n'),
    ],
}

PAGE_LAYER = "chrome/browser/android/compositor/scene_layer/static_tab_scene_layer.cc"
PAGE_LAYOUT = "chrome/android/java/src/org/chromium/chrome/browser/compositor/layouts/StaticLayout.java"
PAGE_HOLDER = "chrome/android/java/src/org/chromium/chrome/browser/compositor/CompositorViewHolder.java"
TABLET_EDITS = {
    PAGE_LAYER: [
        (
            '#include "ui/android/view_android.h"\n',
            '#include "ui/android/view_android.h"\n#include "ui/base/device_form_factor.h"\n'
            '#include "ui/gfx/geometry/rounded_corners_f.h"\n#include "ui/gfx/geometry/size.h"\n',
        ),
        (
            "namespace {\n\nstatic bool LayerDraws(",
            """namespace {

constexpr float kTabletPageCorner = 22.f;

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

static bool LayerDraws(""",
        ),
        (
            "  content_layer_->layer()->SetIsDrawable(true);\n",
            """  content_layer_->layer()->SetIsDrawable(true);
  RoundTabletPage(content_layer_->layer().get(), layer_->RootLayer(),
                  tab_content_manager_->GetTab(id), x, y);
""",
        ),
    ],
    PAGE_LAYOUT: [
        (
            "        mModel.set(LayoutTab.BACKGROUND_COLOR, ThemeUtils.getBackgroundColor(tab));\n",
            """        mModel.set(
                LayoutTab.BACKGROUND_COLOR,
                mHandlesTabLifecycles
                        ? toolbarTheme.getToolbarBackgroundColor(tab)
                        : ThemeUtils.getBackgroundColor(tab));
""",
        ),
    ],
    PAGE_HOLDER: [
        ("import android.graphics.Color;\n", "import android.graphics.Color;\nimport android.graphics.Outline;\n"),
        ("import android.view.ViewGroup;\n", "import android.view.ViewGroup;\nimport android.view.ViewOutlineProvider;\n"),
        (
            "import org.chromium.ui.base.ApplicationViewportInsetTracker;\n",
            "import org.chromium.ui.base.ApplicationViewportInsetTracker;\nimport org.chromium.ui.base.DeviceFormFactor;\n",
        ),
        ("            addView(mView, 1);\n", "            addView(mView, 1);\n            roundPageOnTablet(mView);\n"),
        (
            "    private void updateContentOverlayVisibility(boolean show) {\n",
            """    private void roundPageOnTablet(View page) {
        if (!DeviceFormFactor.isNonMultiDisplayContextOnTablet(getContext())) return;
        float corner = 22 * getResources().getDisplayMetrics().density;
        page.setOutlineProvider(
                new ViewOutlineProvider() {
                    @Override
                    public void getOutline(View view, Outline outline) {
                        int bottom = view.getHeight() + (int) corner;
                        outline.setRoundRect(0, 0, view.getWidth(), bottom, corner);
                    }
                });
        page.setClipToOutline(true);
    }

    private void updateContentOverlayVisibility(boolean show) {
""",
        ),
    ],
}

FONT_EDITS = {
    "ui/android/BUILD.gn": [
        (
            '    "java/res/font/accent_font.xml",\n',
            '    "java/res/font/accent_font.xml",\n'
            + "".join(f'    "java/res/font/{name}",\n' for name in KITE_FONTS),
        ),
        (
            '    "java/src/org/chromium/ui/util/ColorUtils.java",\n',
            '    "java/src/org/chromium/ui/util/ColorUtils.java",\n'
            '    "java/src/org/chromium/ui/util/KitePage.java",\n',
        ),
    ],
    f"{UI_RES}/values/styles.xml": [
        (FONT_FAMILY % "sans-serif", FONT_FAMILY % "@font/kite_ui"),
        (FONT_FAMILY % "sans-serif-medium", FONT_FAMILY % "@font/kite_ui_medium"),
        (
            '    <style name="TextAppearance.Headline">\n' + FONT_FAMILY % "@font/accent_font",
            '    <style name="TextAppearance.Headline">\n' + FONT_FAMILY % "@font/kite_title",
        ),
        (
            '    <style name="TextAppearance.Headline2">\n' + FONT_FAMILY % "@font/accent_font",
            '    <style name="TextAppearance.Headline2">\n' + FONT_FAMILY % "@font/kite_title",
        ),
        (
            '    <style name="TextAppearance.TextAccentLarge" parent="TextAppearance.TextLarge">\n'
            + FONT_FAMILY % "@font/accent_font",
            '    <style name="TextAppearance.TextAccentLarge" parent="TextAppearance.TextLarge">\n'
            + FONT_FAMILY % "@font/kite_ui_medium",
        ),
    ],
    "components/browser_ui/styles/android/java/res/values/styles.xml": [
        (FONT_FAMILY % "@font/accent_font", FONT_FAMILY % "@font/kite_title"),
    ],
}

THEME_READY = """        if (ChromeFeatureList.isEnabled(
                ChromeFeatureList.DARKEN_WEBSITES_CHECKBOX_IN_THEMES_SETTING)) {
            WebContentsDarkModeMessageController"""

KITE_THEME_READY = """        KiteLook.connectOled((ChromeSwitchPreference) findPreference(KiteLook.OLED));
        KiteLook.connectDailyPhoto(
                (ChromeSwitchPreference) findPreference(KiteLook.DAILY_PHOTO));

"""

KITE_THEME_CHOICES = """        android:key="ui_theme_pref" />
    <org.chromium.components.browser_ui.settings.ChromeSwitchPreference
        android:key="kite_oled"
        android:title="@string/kite_oled"
        android:summary="@string/kite_oled_summary"
        android:persistent="false" />
    <org.chromium.components.browser_ui.settings.ChromeSwitchPreference
        android:key="kite_daily_photo"
        android:title="@string/kite_daily_photo"
        android:summary="@string/kite_daily_photo_summary"
        android:persistent="false" />
"""

NTP_THEME = "chrome/browser/ntp_customization/java/src/org/chromium/chrome/browser/ntp_customization/theme"

LOCAL_THEME_EDITS = {
    f"{NTP_THEME}/NtpThemeMediator.java": [
        (
            "        initTrailingIcon();\n        fetchAndSetThemeCollectionsLeadingIcon();\n    }\n",
            "        initTrailingIcon();\n    }\n",
        ),
    ],
    f"{NTP_THEME}/NtpThemeBottomSheetView.java": [
        (
            "        container.addView(mThemeCollectionsSection);\n",
            "        container.addView(mThemeCollectionsSection);\n"
            "        mThemeCollectionsSection.setVisibility(GONE);\n"
            "        findViewById(R.id.learn_more_button).setVisibility(GONE);\n",
        ),
    ],
}

THEME_EDITS = {
    f"{NIGHT_MODE}/java/res/xml/theme_preferences.xml": [
        ('        android:key="ui_theme_pref" />\n', KITE_THEME_CHOICES),
    ],
    f"{NIGHT_MODE_JAVA}/settings/ThemeSettingsFragment.java": [
        (THEME_READY, KITE_THEME_READY + THEME_READY),
        (
            "import org.chromium.chrome.browser.night_mode.NightModeUtils;\n",
            "import org.chromium.chrome.browser.night_mode.KiteLook;\n"
            "import org.chromium.chrome.browser.night_mode.NightModeUtils;\n",
        ),
        (
            "import org.chromium.components.browser_ui.settings.CustomDividerFragment;\n",
            "import org.chromium.components.browser_ui.settings.ChromeSwitchPreference;\n"
            "import org.chromium.components.browser_ui.settings.CustomDividerFragment;\n",
        ),
    ],
    f"{NIGHT_MODE}/BUILD.gn": [
        (
            '    "java/src/org/chromium/chrome/browser/night_mode/NightModeMetrics.java",\n',
            '    "java/src/org/chromium/chrome/browser/night_mode/KiteLook.java",\n'
            '    "java/src/org/chromium/chrome/browser/night_mode/NightModeMetrics.java",\n',
        ),
        (
            '    "java/res/layout/radio_button_group_theme_preference.xml",\n',
            '    "java/res/layout/radio_button_group_theme_preference.xml",\n'
            '    "java/res/values/kite_look.xml",\n',
        ),
    ],
}

PRIVATE_TAB_EDITS = {
    f"{CHROME_JAVA}/ntp/IncognitoNewTabPageView.java": [
        (
            "        @ColorInt int bgColor = getContext().getColor(R.color.ntp_bg_incognito);\n",
            "        @ColorInt int bgColor = KiteSky.privateHorizon();\n"
            "        setBackground(KiteSky.forPrivateTabs(getContext()));\n",
        ),
        (
            "        mScrollView.setBackgroundColor(bgColor);\n",
            "        mScrollView.setBackgroundColor(Color.TRANSPARENT);\n",
        ),
        ("import android.graphics.Canvas;\n", "import android.graphics.Canvas;\nimport android.graphics.Color;\n"),
    ],
    "chrome/android/java/res/values/colors.xml": [
        (
            '<color name="ntp_bg_incognito">@color/default_bg_color_dark<',
            '<color name="ntp_bg_incognito">#FF070B1C<',
        ),
    ],
}

LOGO_STUB = """    <ViewStub
        android:id="@+id/logo_view_stub"
"""

SEARCH_STUB = """    <ViewStub
        android:id="@+id/search_box_stub"
        android:layout_width="match_parent"
        android:layout_height="wrap_content" />
"""

KITE_HEADER = """    <org.chromium.chrome.browser.ntp.KiteHomeHeader
        android:layout_width="match_parent"
        android:layout_height="wrap_content" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        android:visibility="gone">

"""

FEED_COLOUR = """    private void setBackgroundColor(@ColorInt int backgroundColor) {
        mRecyclerView.setBackgroundColor(backgroundColor);
"""

KITE_FEED_COLOUR = """    private void setBackgroundColor(@ColorInt int backgroundColor) {
        if (backgroundColor == mDefaultBackgroundColor) {
            mRecyclerView.setBackgroundColor(Color.TRANSPARENT);
            if (mNtpBackgroundImageCoordinator != null) {
                mNtpBackgroundImageCoordinator.clearBackground();
            }
            if (mNtpHeader != null) mNtpHeader.setBackgroundColor(Color.TRANSPARENT);
            mRootView.setBackground(new KiteSky(mActivity));
            return;
        }
        mRootView.setBackground(null);
        mRecyclerView.setBackgroundColor(backgroundColor);
"""

JAVA_EDITS = {
    f"{CHROME_JAVA}/tabmodel/ChromeTabCreator.java": [
        (
            "            } else if ((!openInForeground && SysUtils.isLowEndDevice())\n"
            "                    || type == TabLaunchType.FROM_SYNC_BACKGROUND\n                    || disableRenderer) {\n",
            "            } else if (inContainer == null\n"
            "                    && ((!openInForeground && SysUtils.isLowEndDevice())\n"
            "                            || type == TabLaunchType.FROM_SYNC_BACKGROUND\n"
            "                            || type == TabLaunchType.FROM_TAB_LIST_INTERFACE_BACKGROUND\n"
            "                            || disableRenderer)) {\n",
        ),
        (
            "            } else if (WarmupManager.getInstance()\n                    .hasSpareTab(getProfile(), /* targetsNetwork= */ false)) {\n",
            "            } else if (inContainer == null\n                    && WarmupManager.getInstance()\n"
            "                            .hasSpareTab(getProfile(), /* targetsNetwork= */ false)) {\n",
        ),
        (
            "            @TabCreationState int creationState = TabCreationState.LIVE_IN_FOREGROUND;\n            if (isReparenting) {\n",
            "            @TabCreationState int creationState = TabCreationState.LIVE_IN_FOREGROUND;\n"
            "            WebContents inContainer =\n"
            "                    isReparenting || asyncParams != null || mIncognito\n"
            "                            ? null\n"
            "                            : KiteBridge.contentsForLink(parent, url, !openInForeground);\n"
            "            if (isReparenting) {\n",
        ),
        (
            "                                .setInitiallyHidden(!openInForeground)\n"
            "                                .build();\n                if (copyHistory && parent != null) {\n",
            "                                .setInitiallyHidden(!openInForeground)\n"
            "                                .setWebContents(inContainer)\n"
            "                                .build();\n                if (copyHistory && parent != null) {\n",
        ),
        (
            "import org.chromium.chrome.browser.incognito.IncognitoUtils;\n",
            "import org.chromium.chrome.browser.incognito.IncognitoUtils;\n"
            "import org.chromium.chrome.browser.kite.KiteBridge;\n",
        ),
    ],
    f"{CHROME_JAVA}/tab/TabImpl.java": [
        (
            "        try (TraceEvent e = TraceEvent.scoped(\"Tab.loadUrl\")) {\n",
            "        try (TraceEvent e = TraceEvent.scoped(\"Tab.loadUrl\")) {\n"
            "            if (KitePages.leaveContainer(this, params.getUrl())) {\n"
            "                return new LoadUrlResult(\n"
            "                        TabLoadStatus.DEFAULT_PAGE_LOAD, /* navigationHandle= */ null);\n"
            "            }\n",
        ),
        (
            "import org.chromium.chrome.browser.flags.ChromeFeatureList;\n",
            "import org.chromium.chrome.browser.flags.ChromeFeatureList;\n"
            "import org.chromium.chrome.browser.kite.KitePages;\n",
        ),
    ],
    f"{CHROME_JAVA}/ntp/NewTabPage.java": [
        (
            "    public static boolean isInSingleUrlBarMode(boolean isLff) {\n        return !isLff;\n",
            "    public static boolean isInSingleUrlBarMode(boolean isLff) {\n        return false;\n",
        ),
    ],
    f"{CHROME_JAVA}/firstrun/FirstRunFlowSequencer.java": [
        (
            "        if (FirstRunStatus.getFirstRunFlowComplete()) {\n            // Promo pages",
            "        if (!FirstRunStatus.getFirstRunFlowComplete()) {\n"
            "            FirstRunStatus.setFirstRunFlowComplete(true);\n        }\n"
            "        if (FirstRunStatus.getFirstRunFlowComplete()) {\n            // Promo pages",
        ),
    ],
    FLAGS_JAVA: [
        (
            "                    ANDROID_VERTICAL_TABS,\n                    /* defaultValue= */ false,\n",
            "                    ANDROID_VERTICAL_TABS,\n                    /* defaultValue= */ true,\n",
        ),
        (
            '                    ANDROID_VERTICAL_TABS, "enable_by_default", /* defaultValue= */ false);\n',
            '                    ANDROID_VERTICAL_TABS, "enable_by_default", /* defaultValue= */ true);\n',
        ),
    ],
    "chrome/browser/flags/android/chrome_feature_list.cc": [
        (
            "BASE_FEATURE(kAndroidVerticalTabs, base::FEATURE_DISABLED_BY_DEFAULT);\n",
            "BASE_FEATURE(kAndroidVerticalTabs, base::FEATURE_ENABLED_BY_DEFAULT);\n",
        ),
    ],
    FEED_JAVA: [
        (FEED_COLOUR, KITE_FEED_COLOUR),
        (
            "                    mHeaderView.setBackgroundColor(mDefaultBackgroundColor);\n",
            "                    mHeaderView.setBackgroundColor(Color.TRANSPARENT);\n",
        ),
        (
            "import org.chromium.chrome.browser.ntp_customization.NtpCustomizationUtils.NtpBackgroundType;\n",
            "import org.chromium.chrome.browser.ntp.KiteSky;\n"
            "import org.chromium.chrome.browser.ntp_customization.NtpCustomizationUtils.NtpBackgroundType;\n",
        ),
    ],
    "chrome/android/java/res/layout/mv_tiles_layout.xml": [
        (
            '    android:background="@drawable/home_surface_ui_background"\n',
            '    android:background="@android:color/transparent"\n',
        ),
    ],
    f"{CHROME_JAVA}/suggestions/tile/SuggestionsTileView.java": [
        (
            "import android.content.Context;\n",
            "import android.content.Context;\nimport android.content.res.ColorStateList;\n",
        ),
        (
            "import org.chromium.build.annotations.NullMarked;\n",
            "import org.chromium.build.annotations.NullMarked;\n"
            "import org.chromium.build.annotations.Nullable;\n",
        ),
        (
            "import org.chromium.chrome.browser.ntp.NewTabPageUtils;\n",
            "import org.chromium.chrome.browser.ntp.KiteGlass;\n",
        ),
        (
            "    private SiteSuggestion mData;\n",
            "    private SiteSuggestion mData;\n    private @Nullable Runnable mRecolour;\n",
        ),
        (
            "        if (NewTabPageUtils.isNtpAuroraV2Enabled()) {\n"
            "            mIconBackgroundView.setBackgroundResource(\n"
            "                    R.drawable.tile_view_icon_background_modern_rounded);\n"
            "            findViewById(R.id.tile_view_highlight)\n"
            "                    .setBackgroundResource(R.drawable.tile_view_highlight_rounded);\n"
            "        }\n",
            "        findViewById(R.id.tile_view_highlight)\n"
            "                .setBackgroundResource(R.drawable.tile_view_highlight_rounded);\n"
            "        mRecolour = KiteGlass.dressTile(this);\n",
        ),
        (
            "    // TileView override.\n    @Override\n    public boolean isDraggable() {\n",
            "    @Override\n    public void setIconTint(@Nullable ColorStateList color) {\n"
            "        super.setIconTint(color);\n"
            "        if (color != null && mRecolour != null) mRecolour.run();\n    }\n\n"
            "    // TileView override.\n    @Override\n    public boolean isDraggable() {\n",
        ),
    ],
    HOME_LAYOUT: [
        (LOGO_STUB, KITE_HEADER + LOGO_STUB),
        (SEARCH_STUB, SEARCH_STUB + "    </LinearLayout>\n"),
        (SPACER, BLOCKED_LINE + SPACER),
    ],
    "chrome/android/chrome_java_sources.gni": [
        (
            '  "java/src/org/chromium/chrome/browser/ntp/NativePageRootFrameLayout.java",\n',
            '  "java/src/org/chromium/chrome/browser/kite/KiteBridge.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KiteMenuPlan.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KiteNearby.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KitePages.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KiteSettings.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KiteShield.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KiteUpdater.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KiteVault.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/KiteBlockedLine.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/KiteDailyPhoto.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/KiteGlass.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/KiteHomeHeader.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/KiteSky.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/KiteWelcome.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/NativePageRootFrameLayout.java",\n',
        ),
    ],
    "chrome/android/chrome_java_resources.gni": [
        (
            '  "java/res/font/reader_mode_lexend.xml",\n',
            '  "java/res/font/reader_mode_lexend.xml",\n'
            + "".join(f'  "java/res/{name}",\n' for name in KITE_RESOURCES),
        ),
        (
            '  "java/res/font/reader_mode_lexend.xml",\n',
            "".join(f'  "java/res/{name}",\n' for name in MENU_DRAWINGS) + '  "java/res/font/reader_mode_lexend.xml",\n',
        ),
    ],
}


class AndroidKiteError(Exception):
    pass


def to_linear(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def from_linear(c):
    c = 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
    return round(max(0.0, min(1.0, c)) * 255)


def oklab_of(hex_color):
    r, g, b = (to_linear(int(hex_color[i:i + 2], 16)) for i in (1, 3, 5))
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)


def linear_of_oklab(lightness, a, b):
    l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (lightness - 0.0894841775 * a - 1.2914855480 * b) ** 3
    return (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)


def lstar(rgb):
    y = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
    return 116 * y ** (1 / 3) - 16 if y > 0.008856 else 903.3 * y


def in_gamut(rgb):
    return all(-0.0005 <= c <= 1.0005 for c in rgb)


def tone(seed, strength, level):
    _, a, b = oklab_of(seed)
    if level <= 0:
        return "#000000"
    if level >= 100:
        return "#FFFFFF"
    scale = strength
    while True:
        low, high = 0.0, 1.0
        for _ in range(40):
            mid = (low + high) / 2
            if lstar(linear_of_oklab(mid, a * scale, b * scale)) < level:
                low = mid
            else:
                high = mid
        rgb = linear_of_oklab(high, a * scale, b * scale)
        if in_gamut(rgb) or scale <= 0:
            return "#%02X%02X%02X" % tuple(from_linear(c) for c in rgb)
        scale = max(0.0, scale - 0.02)


def recolour(text):
    count = 0

    def replace(match):
        nonlocal count
        head, group, level, alpha, _, tail = match.groups()
        seed, strength = SEEDS[group]
        colour = tone(seed, strength, int(level))[1:]
        count += 1
        if alpha is not None:
            return f"{head}#{round(int(alpha) * 2.55):02X}{colour}{tail}"
        return f"{head}#{colour}{tail}"

    return ENTRY.sub(replace, text), count


def recolour_surfaces(text):
    for name, colour in SURFACES.items():
        entry = re.compile(rf'(<color name="gm3_baseline_{name}">)#[0-9A-Fa-f]{{6}}(</color>)')
        text, count = entry.subn(rf"\g<1>{colour}\g<2>", text)
        if count != 1:
            raise AndroidKiteError(f"{PALETTE_FILE} changed; {name} was found {count} times")
    return text


def copy_if_new(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.is_file() or target.read_bytes() != source.read_bytes():
        shutil.copyfile(source, target)


def replace_once(path, old, new):
    text = read(path)
    gone = old not in text
    if gone if new in old else new in text and (gone or old in new):
        return
    if text.count(old) != 1:
        raise AndroidKiteError(f"expected text not found exactly once in {path}: {old.strip()[:80]}")
    write(path, text.replace(old, new, 1))


def add_photos(source, target, kite):
    photos = PHOTO.findall(read(kite / "chromium-ui/src/lib/photos.ts"))
    text = read(source)
    if len(photos) < 10 or text.count("PHOTOS = {};") != 1:
        raise AndroidKiteError("photos.ts or KiteDailyPhoto.java changed; review the home page photos")
    rows = "".join(f'        {{"{file}", "{by}"}},\n' for file, by in photos)
    text = text.replace("PHOTOS = {};", "PHOTOS = {\n" + rows + "    };")
    if not target.is_file() or read(target) != text:
        write(target, text)


def show_kite_in_icon(src):
    for name in APP_ICONS:
        path = src / name
        text = read(path)
        if "<adaptive-icon" not in text:
            raise AndroidKiteError(f"{name} changed; review the app icon")
        if text != KITE_ICON:
            write(path, KITE_ICON)


def redesign(src, kite):
    show_kite_in_icon(src)
    own = kite / "engine/kite/android"
    for name, folder in KITE_JAVA.items():
        if name != "KiteDailyPhoto.java":
            copy_if_new(own / "java" / name, src / folder / name)
    for name in KITE_RESOURCES + MENU_DRAWINGS:
        copy_if_new(own / "res" / name, src / "chrome/android/java/res" / name)
    for name in android_glass.TOOLBAR_PICTURES:
        copy_if_new(own / "toolbar" / name, src / TOOLBAR / "java/res" / name)
    for name in android_tablet.TOOLBAR_FILES:
        copy_if_new(own / "tablet" / name, src / TOOLBAR / "java/res" / name)
    for name in android_tablet.HOME_FILES:
        copy_if_new(own / "tablet" / name, src / "chrome/android/java/res" / name)
    for part in (android_lists, android_settings, android_quiet, android_polish, android_panel):
        for name, folder in part.JAVA.items():
            copy_if_new(own / "java" / name, src / folder / name)
        for name, target in part.FILES.items():
            copy_if_new(own / name, src / target)
    copy_if_new(own / "ui/values/kite_look.xml", src / NIGHT_MODE / "java/res/values/kite_look.xml")
    copy_if_new(own / "hub/kite_tabs.xml", src / HUB / "android/res/values/kite_tabs.xml")
    add_photos(own / "java/KiteDailyPhoto.java", src / KITE_JAVA["KiteDailyPhoto.java"] / "KiteDailyPhoto.java", kite)
    fonts = src / UI_RES / "font"
    fonts.mkdir(parents=True, exist_ok=True)
    copy_if_new(own / "res/font/kite_display.ttf", fonts / "kite_title.ttf")
    for name in ("kite_ui.xml", "kite_ui_medium.xml"):
        copy_if_new(own / "ui/font" / name, fonts / name)
    if not (fonts / "kite_ui_variable.ttf").is_file():
        (fonts / "kite_ui_variable.ttf").write_bytes(fetch_font(FONT_URL, FONT_SHA256))
    for part in PARTS:
        upgrades = part.UPGRADES
        for name, edits in upgrades.items():
            text = read(src / name)
            for old, new in edits:
                if old in text:
                    text = text.replace(old, new)
                    write(src / name, text)
    for name, edits in (JAVA_EDITS | MENU_EDITS | BADGE_EDITS | FLOATING_BAR_EDITS | SHAPE_EDITS | TABLET_EDITS | FONT_EDITS | THEME_EDITS | LOCAL_THEME_EDITS | PRIVATE_TAB_EDITS).items():
        for old, new in edits:
            replace_once(src / name, old, new)
    for part in PARTS:
        for name, edits in part.EDITS.items():
            for old, new in edits:
                replace_once(src / name, old, new)


def use_translate_drawing(src, kite):
    own = kite / "engine/kite/android/ui/drawable"
    shutil.copyfile(own / "ic_translate.xml", src / "chrome/android/java/res/drawable/ic_translate.xml")
    folder = src / "components/translate/content/android"
    text = read(folder / "BUILD.gn")
    listed = re.findall(r'    "(java/res/drawable-\w+/message_translate_compact\.png)",\n', text)
    if not listed:
        if TRANSLATE_DRAWING in text:
            return
        raise AndroidKiteError("the translate message has no drawing to replace")
    text = re.sub(r'(    "java/res/drawable-\w+/message_translate_compact\.png",\n)+', f'    "{TRANSLATE_DRAWING}",\n', text)
    write(folder / "BUILD.gn", text)
    for picture in folder.glob("java/res/drawable-*/message_translate_compact.png"):
        picture.unlink()
    (folder / "java/res/drawable").mkdir(parents=True, exist_ok=True)
    shutil.copyfile(own / "message_translate_compact.xml", folder / TRANSLATE_DRAWING)


def apply(src, kite):
    use_translate_drawing(src, kite)
    palette = src / PALETTE_FILE
    text = read(palette)
    if "<!-- kite -->" not in text:
        text, count = recolour(text)
        if count < 30:
            raise AndroidKiteError(f"{PALETTE_FILE} changed; only {count} baseline colours found")
        text = recolour_surfaces(text).replace("<resources", "<!-- kite -->\n<resources", 1)
        write(palette, text)
    address = src / ADDRESS_BAR_FILE
    java = read(address)
    if BOTTOM_DEFAULT not in java:
        if java.count(TOP_DEFAULT) != 1:
            raise AndroidKiteError("AddressBarPreference.java changed; review the bottom address bar default")
        write(address, java.replace(TOP_DEFAULT, BOTTOM_DEFAULT, 1))
    redesign(src, kite)


def main():
    if len(sys.argv) != 3:
        print("usage: android_kite.py <chromium src> <kite checkout>", file=sys.stderr)
        return 2
    try:
        apply(Path(sys.argv[1]), Path(sys.argv[2]))
    except AndroidKiteError as error:
        print(f"::error title=Kite Android look::{error}")
        return 1
    print("Kite colours, font, home page, menu, bottom address bar and tablet sidebar set for Android")
    return 0


if __name__ == "__main__":
    sys.exit(main())
