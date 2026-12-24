CHROME = "chrome/android/java/src/org/chromium/chrome/browser"
FLAGS = "chrome/browser/flags/android/java/src/org/chromium/chrome/browser/flags/ChromeFeatureList.java"
TIPS = "chrome/browser/educational_tip/java/src/org/chromium/chrome/browser/educational_tip"
HELP = "chrome/browser/user_education/java/src/org/chromium/chrome/browser/user_education"
TABS = "chrome/android/features/tab_ui/java/src/org/chromium/chrome/browser/tasks/tab_management"

TRANSLATE = "components/translate/content/android"

JAVA = {}

FILES = {
    "pages/drawable/message_translate_compact.xml": f"{TRANSLATE}/java/res/drawable/message_translate_compact.xml",
}

GOOGLE_PICTURES = "".join(
    f'    "java/res/drawable-{size}/message_translate_compact.png",\n' for size in ("hdpi", "mdpi", "xhdpi", "xxhdpi", "xxxhdpi")
)

UPGRADES = {
    f"{CHROME}/ui/system/StatusBarColorController.java": [
        (
            "        return mCurrentTab != null\n"
            "                && !mCurrentTab.isIncognitoBranded()\n"
            '                && "chrome".equals(mCurrentTab.getUrl().getScheme());\n',
            "        if (mCurrentTab == null || mCurrentTab.isIncognitoBranded()) return false;\n"
            "        String scheme = mCurrentTab.getUrl().getScheme();\n"
            '        return "chrome".equals(scheme) || "chrome-native".equals(scheme);\n',
        ),
    ],
}

EDITS = {
    FLAGS: [('"show_tip_bottom_sheet", true);', '"show_tip_bottom_sheet", false);')],
    f"{HELP}/UserEducationHelper.java": [
        (
            "        if (iphCommand == null) return;\n\n        if (mProfile == null) {\n",
            "        if (iphCommand == null) return;\n"
            '        if (!org.chromium.base.CommandLine.getInstance().hasSwitch("kite-tips")) return;\n\n'
            "        if (mProfile == null) {\n",
        ),
    ],
    f"{TIPS}/EducationalTipModuleBuilder.java": [
        (
            "        return EducationalTipModuleUtils.getModuleTypes().contains(mModuleType);\n",
            '        return org.chromium.base.CommandLine.getInstance().hasSwitch("kite-tips")\n'
            "                && EducationalTipModuleUtils.getModuleTypes().contains(mModuleType);\n",
        ),
        (
            "            return SetupListModuleUtils.isModuleEligible(mModuleType);\n",
            '            return org.chromium.base.CommandLine.getInstance().hasSwitch("kite-tips")\n'
            "                    && SetupListModuleUtils.isModuleEligible(mModuleType);\n",
        ),
    ],
    f"{TRANSLATE}/BUILD.gn": [(GOOGLE_PICTURES, '    "java/res/drawable/message_translate_compact.xml",\n')],
    f"{TRANSLATE}/java/src/org/chromium/components/translate/TranslateMessage.java": [
        (
            "                                    R.drawable.message_translate_compact)\n"
            "                            .with(\n"
            "                                    MessageBannerProperties.ICON_TINT_COLOR,\n"
            "                                    MessageBannerProperties.TINT_NONE)\n",
            "                                    R.drawable.message_translate_compact)\n",
        ),
    ],
    f"{TABS}/archived_tabs_auto_delete_promo/ArchivedTabsAutoDeletePromoManager.java": [
        (
            "        if (checkConditions()) {\n",
            '        if (org.chromium.base.CommandLine.getInstance().hasSwitch("kite-tips")\n'
            "                && checkConditions()) {\n",
        ),
    ],
    f"{CHROME}/ui/system/StatusBarColorController.java": [
        (
            "                    @Override\n"
            "                    public void onDidChangeThemeColor(Tab tab, @ColorInt int color) {\n",
            "                    @Override\n"
            "                    public void onUrlUpdated(Tab tab) {\n"
            "                        updateStatusBarColor();\n"
            "                    }\n\n"
            "                    @Override\n"
            "                    public void onDidChangeThemeColor(Tab tab, @ColorInt int color) {\n",
        ),
        (
            "            return mBackgroundColorForNtp;\n        }\n\n"
            "        // Return status bar color to match the toolbar.\n",
            "            return mBackgroundColorForNtp;\n        }\n\n"
            "        if (showsKitePage()) {\n"
            "            return org.chromium.ui.util.KitePage.skyTop(mWindow.getContext());\n"
            "        }\n\n"
            "        // Return status bar color to match the toolbar.\n",
        ),
        (
            "    private @ColorInt int calculateDefaultStatusBarColor() {\n",
            "    private boolean showsKitePage() {\n"
            "        if (mCurrentTab == null || mCurrentTab.isIncognitoBranded()) return false;\n"
            "        String scheme = mCurrentTab.getUrl().getScheme();\n"
            '        return "chrome".equals(scheme) || "chrome-native".equals(scheme);\n'
            "    }\n\n"
            "    private @ColorInt int calculateDefaultStatusBarColor() {\n",
        ),
    ],
    f"{CHROME}/tabbed_mode/TabbedRootUiCoordinator.java": [
        (
            "            if (CommandLine.getInstance().hasSwitch(ChromeSwitches.DISABLE_STARTUP_PROMOS)) {\n"
            "                return false;\n",
            "            if (CommandLine.getInstance().hasSwitch(ChromeSwitches.DISABLE_STARTUP_PROMOS)\n"
            '                    || !CommandLine.getInstance().hasSwitch("kite-tips")) {\n'
            "                return false;\n",
        ),
        (
            "    private boolean mPromosEvaluatedForCurrentForeground;\n",
            "    private boolean mPromosEvaluatedForCurrentForeground = true;\n",
        ),
        (
            "                        mPromosEvaluatedForCurrentForeground = false;\n",
            "                        mPromosEvaluatedForCurrentForeground = true;\n",
        ),
    ],
}
