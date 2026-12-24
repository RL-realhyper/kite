CHROME = "chrome/android/java/src/org/chromium/chrome/browser"
TOOLBAR_TOP = "chrome/browser/ui/android/toolbar/java/src/org/chromium/chrome/browser/toolbar/top"
OMNIBOX = "chrome/browser/ui/android/omnibox/java/src/org/chromium/chrome/browser/omnibox"
TAB_UI = "chrome/android/features/tab_ui/java/src/org/chromium/chrome/browser/tasks/tab_management"
CRASH_PAGE = "chrome/browser/tab/java/src/org/chromium/chrome/browser/tab/SadTab.java"

JAVA = {}

FILES = {}

UPGRADES = {}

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
    f"{TOOLBAR_TOP}/ToolbarPhone.java": [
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
