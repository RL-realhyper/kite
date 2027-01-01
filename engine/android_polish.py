CHROME = "chrome/android/java/src/org/chromium/chrome/browser"
TOOLBAR_TOP = "chrome/browser/ui/android/toolbar/java/src/org/chromium/chrome/browser/toolbar/top"
OMNIBOX = "chrome/browser/ui/android/omnibox/java/src/org/chromium/chrome/browser/omnibox"
TAB_UI = "chrome/android/features/tab_ui/java/src/org/chromium/chrome/browser/tasks/tab_management"
CRASH_PAGE = "chrome/browser/tab/java/src/org/chromium/chrome/browser/tab/SadTab.java"

SITE_CARD = "components/page_info/android/java/src/org/chromium/components/page_info/PageInfoDialog.java"

JAVA = {}

FILES = {}

ROUND_CARD = """                    setBackground(new InsetDrawable(background, gap));
                    setClipToOutline(true);
                    setPadding(gap, gap + corner / 2, gap, gap + corner / 2);
"""

UPGRADES = {
    SITE_CARD: [
        (
            "                    setBackground(new InsetDrawable(background, gap));\n"
            "                    setPadding(gap, gap + corner / 2, gap, gap + corner / 2);\n",
            ROUND_CARD,
        ),
    ],
    f"{TAB_UI}/TabListMediator.java": [
        (
            '            return TextUtils.isEmpty(url) ? "" : url.replaceFirst("^chrome://(kite/)?", "kite://");\n',
            '            return TextUtils.isEmpty(url) ? "" : url;\n',
        ),
    ],
}

NAME_OF_PAGE = """    private static String nameOfPage(String address) {
        if (!address.matches("^(kite|chrome|chrome-native)://.+")) return address;
        String[] parts = address.split("[/?#]+");
        int place = parts.length > 2 && "kite".equals(parts[1]) ? 2 : 1;
        String name = parts.length > place ? parts[place].replace('-', ' ') : "";
        if (name.isEmpty()) return address;
        return Character.toUpperCase(name.charAt(0)) + name.substring(1);
    }

"""

EDITS = {
    "components/send_tab_to_self/entry_point_display_reason.cc": [
        (
            "#if BUILDFLAG(IS_CHROMEOS)\n  // In-browser sign-in is not supported on ChromeOS",
            "#if BUILDFLAG(IS_CHROMEOS) || BUILDFLAG(IS_ANDROID)\n"
            "  // In-browser sign-in is not supported on ChromeOS",
        ),
    ],
    f"{CHROME}/contextmenu/ChromeContextMenuPopulator.java": [
        (
            "                shareGroup.add(\n"
            "                        createListItem(\n"
            "                                Item.SEND_TAB_TO_SELF,\n"
            "                                /* showInProductHelp= */ false,\n"
            "                                sendTabToSelfDisplayReason != null));\n",
            "                if (sendTabToSelfDisplayReason != null) {\n"
            "                    shareGroup.add(createListItem(Item.SEND_TAB_TO_SELF, false, true));\n"
            "                }\n",
        ),
        (
            "                ModelList utilGroup = new ModelList();\n"
            "                utilGroup.add(\n"
            "                        createListItem(\n"
            "                                Item.TRANSLATE,\n"
            "                                /* showInProductHelp= */ false,\n"
            "                                shouldEnableTranslateItem()));\n"
            "                groupedItems.add(utilGroup);\n",
            "                if (shouldEnableTranslateItem()) {\n"
            "                    ModelList utilGroup = new ModelList();\n"
            "                    utilGroup.add(createListItem(Item.TRANSLATE, false, true));\n"
            "                    groupedItems.add(utilGroup);\n"
            "                }\n",
        ),
    ],
    f"{TOOLBAR_TOP}/ToolbarPhone.java": [
        (
            "        mBrandColorTransitionAnimation.start();\n        mBrandColorTransitionActive = true;\n",
            "        mBrandColorTransitionActive = true;\n        mBrandColorTransitionAnimation.start();\n",
        ),
        (
            "                mLocationBarBackground.draw(canvas);\n            }\n\n"
            "            float locationBarClipLeft =\n",
            "                mLocationBarBackground.draw(canvas);\n            }\n"
            "            mFloatingBar.drawField(\n"
            "                    canvas,\n"
            "                    getWidth(),\n"
            "                    getHeight(),\n"
            "                    mToolbarBackground.getColor(),\n"
            "                    mUrlFocusChangeFraction);\n\n"
            "            float locationBarClipLeft =\n",
        ),
    ],
    f"{OMNIBOX}/OmniboxSuggestionsDropdownEmbedderImpl.java": [
        (
            "                navBarHeight =\n"
            "                        WindowInsetsCompat.toWindowInsetsCompat(contentView.getRootWindowInsets())\n"
            "                                .getInsets(WindowInsetsCompat.Type.navigationBars())\n"
            "                                .bottom;\n",
            "                int keyboardInset =\n"
            "                        WindowInsetsCompat.toWindowInsetsCompat(contentView.getRootWindowInsets())\n"
            "                                .getInsets(WindowInsetsCompat.Type.ime())\n"
            "                                .bottom;\n"
            "                navBarHeight = Math.max(0, keyboardInset - keyboardHeight);\n",
        ),
    ],
    f"{TAB_UI}/TabListMediator.java": [
        (
            '            return TextUtils.isEmpty(url) ? "" : url;\n        }\n        return title;\n    }\n',
            '            return TextUtils.isEmpty(url) ? "" : nameOfPage(url);\n        }\n'
            "        return nameOfPage(title);\n    }\n\n" + NAME_OF_PAGE.rstrip("\n") + "\n",
        ),
    ],
    "components/browser_ui/widget/android/java/res/values-sw600dp/dimens.xml": [
        ("</resources>\n", '    <dimen name="selectable_list_toolbar_height">68dp</dimen>\n</resources>\n'),
    ],
    "chrome/browser/util/android/java/src/org/chromium/chrome/browser/util/BrowserUiUtils.java": [
        (
            "        return ChromeFeatureList.sAndroidPageInfoAsAppMenuItem.isEnabled()\n"
            "                && !DeviceFormFactor.isNonMultiDisplayContextOnTablet(context);\n",
            "        return false;\n",
        ),
        ("import org.chromium.ui.base.DeviceFormFactor;\n", ""),
    ],
    f"{CHROME}/paint_preview/StartupPaintPreviewHelper.java": [
        (
            "        mTabModelSelector.addObserver(mTabModelSelectorObserver);\n    }\n",
            '        if (org.chromium.base.CommandLine.getInstance().hasSwitch("kite-page-previews")) {\n'
            "            mTabModelSelector.addObserver(mTabModelSelectorObserver);\n        }\n    }\n",
        ),
    ],
    f"{TOOLBAR_TOP}/ToolbarControlContainer.java": [
        (
            "                    if (!isNativePage && mConstraintsObserver.areControlsLocked()) {\n",
            "                    boolean isGlass =\n"
            "                            !org.chromium.ui.base.DeviceFormFactor.isNonMultiDisplayContextOnTablet(\n"
            "                                    mToolbarContainer.getContext());\n"
            "                    if (!isNativePage && !isGlass && mConstraintsObserver.areControlsLocked()) {\n",
        ),
    ],
    SITE_CARD: [
        (
            "    private static final int CLOSE_CLEANUP_DELAY_MS = 10;\n",
            "    private static final int CLOSE_CLEANUP_DELAY_MS = 10;\n"
            "    private static final int CARD_CORNER_DP = 28;\n"
            "    private static final int CARD_GAP_DP = 8;\n"
            "    private static final int CARD_BLUR_DP = 14;\n"
            "    private static final float CARD_DIM = 0.28f;\n",
        ),
        (
            "        window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));\n",
            "        window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));\n"
            "        window.setDimAmount(CARD_DIM);\n"
            "        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {\n"
            "            window.addFlags(WindowManager.LayoutParams.FLAG_BLUR_BEHIND);\n"
            "            WindowManager.LayoutParams place = window.getAttributes();\n"
            "            place.setBlurBehindRadius(KitePage.dp(context, CARD_BLUR_DP));\n"
            "            window.setAttributes(place);\n"
            "        }\n",
        ),
        (
            "                    background.setColor(SemanticColorUtils.getColorSurface(getContext()));\n"
            "                    setBackground(background);\n",
            "                    int corner = KitePage.dp(getContext(), CARD_CORNER_DP);\n"
            "                    int gap = KitePage.dp(getContext(), CARD_GAP_DP);\n"
            "                    background.setCornerRadius(corner);\n"
            "                    background.setColor(KitePage.card(getContext()));\n"
            "                    background.setStroke(\n"
            "                            KitePage.dp(getContext(), 1), KitePage.line(getContext()));\n"
            + ROUND_CARD,
        ),
        (
            "import android.graphics.drawable.GradientDrawable;\n",
            "import android.graphics.drawable.GradientDrawable;\n"
            "import android.graphics.drawable.InsetDrawable;\n"
            "import android.os.Build;\n",
        ),
        (
            "import android.view.Window;\n",
            "import android.view.Window;\nimport android.view.WindowManager;\n",
        ),
        ("import org.chromium.components.browser_ui.styles.SemanticColorUtils;\n", ""),
        (
            "import org.chromium.ui.modelutil.PropertyModel;\n",
            "import org.chromium.ui.modelutil.PropertyModel;\nimport org.chromium.ui.util.KitePage;\n",
        ),
    ],
    CRASH_PAGE: [
        (
            "        return context.getColor(R.color.baseline_neutral_90);\n",
            "        return KitePage.ground(nearest(context));\n",
        ),
        (
            "                createView(\n                        context,\n",
            "                createView(\n                        nearest(context),\n",
        ),
        (
            "    /** Constructs and shows a sad tab (Aw, Snap!). */\n",
            "    private Context nearest(Context context) {\n"
            "        WindowAndroid window = mTab.getWindowAndroid();\n"
            "        Context place = window == null ? null : window.getActivity().get();\n"
            "        return place == null ? context : place;\n    }\n\n"
            "    /** Constructs and shows a sad tab (Aw, Snap!). */\n",
        ),
        (
            "        TextView titleText = sadTabView.findViewById(R.id.sad_tab_title);\n",
            "        sadTabView.setBackgroundColor(KitePage.ground(context));\n"
            "        TextView titleText = sadTabView.findViewById(R.id.sad_tab_title);\n"
            "        titleText.setTextColor(KitePage.text(context));\n",
        ),
        (
            "        TextView messageText = sadTabView.findViewById(R.id.sad_tab_message);\n",
            "        TextView messageText = sadTabView.findViewById(R.id.sad_tab_message);\n"
            "        messageText.setTextColor(KitePage.quietText(context));\n",
        ),
        (
            "import org.chromium.ui.widget.ChromeBulletSpan;\n",
            "import org.chromium.ui.base.WindowAndroid;\n"
            "import org.chromium.ui.util.KitePage;\n"
            "import org.chromium.ui.widget.ChromeBulletSpan;\n",
        ),
    ],
}
