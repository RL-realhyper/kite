SETTINGS = "chrome/android/java/src/org/chromium/chrome/browser/settings"
SIZES = "components/browser_ui/widget/android/java/res/values/dimens.xml"
ROWS = "components/browser_ui/widget/android/java/src/org/chromium/components/browser_ui/widget/containment"
TOOLBAR_SHORTCUT = (
    "chrome/browser/ui/android/toolbar/java/src/org/chromium/chrome/browser/toolbar/adaptive/settings/"
    "AdaptiveToolbarSettingsFragment.java"
)

JAVA = {}

FILES = {}

UPGRADES = {}


def size(name, old, new):
    line = '    <dimen name="settings_%s">%s</dimen>\n'
    return (line % (name, old), line % (name, new))


EDITS = {
    TOOLBAR_SHORTCUT: [
        (
            "        if (!args.containsKey(ARG_UI_STATE_CAN_SHOW_UI)) return;\n",
            "        if (args == null || !args.containsKey(ARG_UI_STATE_CAN_SHOW_UI)) return;\n",
        ),
    ],
    SIZES: [
        size("item_rounded_corner_radius_default", "16dp", "22dp"),
        size("item_rounded_corner_radius_inner", "4dp", "0dp"),
        size("item_container_vertical_margin", "1dp", "0dp"),
        size("section_bottom_margin", "8dp", "12dp"),
    ],
    f"{ROWS}/ContainmentViewStyler.java": [
        (
            "        float bottomRadius = style.getBottomRadius();\n",
            "        float bottomRadius = style.getBottomRadius();\n"
            "        int card = SemanticColorUtils.getSettingsContainerBackgroundColor(view.getContext());\n"
            "        if (style.getBackgroundColor() == card) {\n"
            "            view.setBackground(\n"
            "                    KitePage.row(view.getContext(), topRadius > 0f, bottomRadius > 0f));\n"
            "            return;\n"
            "        }\n",
        ),
        (
            "import org.chromium.components.browser_ui.widget.R;\n",
            "import org.chromium.components.browser_ui.widget.R;\nimport org.chromium.ui.util.KitePage;\n",
        ),
    ],
    f"{SETTINGS}/SettingsActivity.java": [
        (
            "        assumeNonNull(getSupportActionBar()).setDisplayHomeAsUpEnabled(true);\n",
            "        assumeNonNull(getSupportActionBar()).setDisplayHomeAsUpEnabled(true);\n"
            "        assumeNonNull(getSupportActionBar()).setHomeAsUpIndicator(KitePage.back(this));\n"
            "        actionBar.setTitleTextAppearance(this, KitePage.titleStyleId());\n"
            "        actionBar.setTitleTextColor(KitePage.text(this));\n",
        ),
        (
            "        int backgroundColor = SemanticColorUtils.getSettingsBackgroundColor(this);\n"
            "        findViewById(R.id.settings_content).setBackgroundColor(backgroundColor);\n"
            "        findViewById(R.id.app_bar_layout).setBackgroundColor(backgroundColor);\n",
            "        findViewById(R.id.settings_activity).setBackground(KitePage.sky(this));\n"
            "        findViewById(R.id.settings_content).setBackgroundColor(Color.TRANSPARENT);\n"
            "        findViewById(R.id.app_bar_layout).setBackgroundColor(Color.TRANSPARENT);\n",
        ),
        (
            "import org.chromium.ui.modaldialog.ModalDialogManager.ModalDialogType;\n",
            "import org.chromium.ui.modaldialog.ModalDialogManager.ModalDialogType;\n"
            "import org.chromium.ui.util.KitePage;\n",
        ),
    ],
}
