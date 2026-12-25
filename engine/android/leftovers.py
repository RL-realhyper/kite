import json
import os
import re
import shutil
import sys
from pathlib import Path

KITE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(KITE / "engine"))

import kite_address
import kite_features
import strings


class LeftoverError(Exception):
    pass


JAVA = "java/src/org/chromium/chrome/browser"
FIRST_START = f"chrome/android/{JAVA}/init/AsyncInitTaskRunner.java"
GOOGLE_UPDATER = f"chrome/browser/omaha/android/{JAVA}/omaha/OmahaBase.java"
SIGNIN_DISC = f"chrome/android/{JAVA}/identity_disc/IdentityDiscController.java"
SIGNIN_BUTTON = f"chrome/browser/ui/android/toolbar/{JAVA}/toolbar/signin_button/SigninButtonMediator.java"
NOTIFICATIONS = f"chrome/browser/notifications/android/{JAVA}/notifications/permissions/NotificationPermissionController.java"
HELP = f"chrome/android/{JAVA}/feedback/HelpAndFeedbackLauncherImpl.java"
FEEDBACK = f"chrome/browser/feedback/android/{JAVA}/feedback/FeedbackPolicyManager.java"
TAB_ICONS = "chrome/browser/ui/android/favicon/java/res"
SITES = "components/ntp_tiles/resources/default_popular_sites.json"
MANIFEST = "chrome/android/java/AndroidManifest.xml"
VERSION = "chrome/version.gni"

FIRST_SITES = [
    {"title": "Wiki", "url": "https://wikipedia.org/"},
    {"title": "Maps", "url": "https://www.openstreetmap.org/"},
    {"title": "Books", "url": "https://www.gutenberg.org/"},
    {"title": "Photos", "url": "https://commons.wikimedia.org/"},
    {"title": "Code", "url": "https://codeberg.org/"},
    {"title": "Music", "url": "https://freemusicarchive.org/"},
    {"title": "Archive", "url": "https://archive.org/"},
]

ACCOUNT_PERMISSIONS = [
    "android.permission.GET_ACCOUNTS",
    "android.permission.MANAGE_ACCOUNTS",
    "android.permission.USE_CREDENTIALS",
    "com.google.android.apps.now.CURRENT_ACCOUNT_ACCESS",
]

HELP_ADDRESS = re.compile(r'(FALLBACK_SUPPORT_URL =\s+)"[^"]*"')
HELP_START = '        RecordUserAction.record("MobileHelpAndFeedback");\n'
HELP_REPORT = re.compile(re.escape(HELP_START) + r"        ScreenshotTask screenshotTask =\n.*?\n    }\n", re.S)

SETTINGS = "chrome/android/java/src/org/chromium/chrome/browser/settings/MainSettings.java"
SETTINGS_LIST = "chrome/android/java/res/xml/main_preferences.xml"
SUGGESTIONS = "chrome/android/java/src/org/chromium/chrome/browser/sync/settings/GoogleServicesSettings.java"
DEVELOPER = "chrome/android/java/src/org/chromium/chrome/browser/tracing/settings/DeveloperSettings.java"
PRIVACY = "chrome/android/java/src/org/chromium/chrome/browser/privacy/settings/PrivacySettings.java"
REPORTS = "chrome/android/java/src/org/chromium/chrome/browser/privacy/settings/PrivacyPreferencesManagerImpl.java"

ONLY_SUGGESTIONS = """        updatePreferences();
        for (int place = 0; place < getPreferenceScreen().getPreferenceCount(); place++) {
            Preference each = getPreferenceScreen().getPreference(place);
            each.setVisible(PREF_SEARCH_SUGGESTIONS.equals(each.getKey()));
        }
    }

    @Override
    public MonotonicObservableSupplier<String> getPageTitle() {
"""
SUGGESTIONS_ROW = """    <org.chromium.components.browser_ui.settings.ChromeBasePreference
        android:key="google_services"
        android:order="6"
        android:title="@string/kite_suggestions"
        android:fragment="org.chromium.chrome.browser.sync.settings.GoogleServicesSettings"/>
"""
TAB_NAME = "chrome/android/java/src/org/chromium/chrome/browser/tab/TabImpl.java"
KITE_TAB_NAME = """    void updateTitle(String title) {
        if (title != null) title = title.replaceFirst("^chrome://(kite/)?", "kite://");
"""
CRASH_PICTURES = "chrome/browser/tab/java/res"
CRASH_PAGE = f"chrome/browser/tab/{JAVA}/tab/SadTab.java"
SIGNIN_PROMO = f"chrome/browser/ui/android/signin/{JAVA}/ui/signin/signin_promo/SigninPromoMediator.java"
HINT = f"chrome/browser/ui/android/omnibox/{JAVA}/omnibox/HintTextUpdater.java"
GOOGLE_ROW = """    <org.chromium.components.browser_ui.settings.ChromeBasePreference
        android:key="google_services"
        android:order="4"
        android:layout="@layout/account_management_account_row"
        android:title="@string/prefs_google_services"
        android:icon="@drawable/ic_google_services_48dp_with_bg"
        android:fragment="org.chromium.chrome.browser.sync.settings.GoogleServicesSettings"/>
"""
GOOGLE_HEADING = """    <org.chromium.components.browser_ui.settings.ChromeBasePreferenceCategory
        android:key="account_and_google_services_section"
        android:order="1"
        android:title="@string/prefs_section_account_and_google_services"/>
"""


def no_search_result(condition, key):
    indent = " " * 20
    old = f"{indent}if ({condition}) {{\n{indent}    indexData.removeEntry(getUniqueId({key}));\n{indent}}}\n"
    return SUGGESTIONS, old, f"{indent}indexData.removeEntry(getUniqueId({key}));\n"


EDITS = [
    (FIRST_START, "        return VersionInfo.isOfficialBuild();\n", "        return false;\n"),
    (
        "media/base/media_switches.cc",
        "BASE_FEATURE(kMediaDrmPreprovisioningAtStartup,\n             base::FEATURE_ENABLED_BY_DEFAULT);\n",
        "BASE_FEATURE(kMediaDrmPreprovisioningAtStartup,\n             base::FEATURE_DISABLED_BY_DEFAULT);\n",
    ),
    (
        GOOGLE_UPDATER,
        "        if (!VersionInfo.isOfficialBuild() || isDisabled()) return;\n",
        "        if (VersionInfo.isOfficialBuild() || isDisabled()) return;\n",
    ),
    (CRASH_PAGE, "        return mSadTabSuccessiveRefreshCounter >= 2;\n", "        return false;\n"),
    (SIGNIN_PROMO, "        return !mMaxImpressionReached && mPromoDelegate.canShowPromo();\n", "        return false;\n"),
    (
        HINT,
        "        return mResourceProvider.getString(\n                searchEngineService.getOmniboxHintStringRes(), searchEngineName);\n",
        "        return mResourceProvider.getString(R.string.omnibox_empty_hint);\n",
    ),
    (SIGNIN_DISC, "profileData));\n        mButtonData.setCanShow(true);\n", "profileData));\n        mButtonData.setCanShow(false);\n"),
    (SIGNIN_BUTTON, "        mShouldShowOnPage = shouldShowOnPage;\n", "        mShouldShowOnPage = false;\n"),
    (
        NOTIFICATIONS,
        "        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || DeviceInfo.isRetailDemoMode()) {\n",
        "        if (!contextual\n"
        "                || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU\n"
        "                || DeviceInfo.isRetailDemoMode()) {\n",
    ),
    (
        FEEDBACK,
        "        return mSharedPreferenceManager.readBoolean(\n                ChromePreferenceKeys.POLICY_USER_FEEDBACK_ALLOWED, true);\n",
        "        return false;\n",
    ),
    (
        "components/ntp_tiles/popular_sites_impl.cc",
        "    FetchPopularSites();\n    return true;\n",
        "    return false;\n",
    ),
    (
        "components/ntp_tiles/icon_cacher_impl.cc",
        "    base::OnceClosure preliminary_icon_available) {\n  // Copy values from |site| before it is moved.\n",
        "    base::OnceClosure preliminary_icon_available) {\n  if (!IconURL(site).is_valid()) {\n    return;\n  }\n\n"
        "  // Copy values from |site| before it is moved.\n",
    ),
    (
        "components/ntp_tiles/features.cc",
        '             "NTPMostLikelyFaviconsFromServer",\n             base::FEATURE_ENABLED_BY_DEFAULT);\n',
        '             "NTPMostLikelyFaviconsFromServer",\n             base::FEATURE_DISABLED_BY_DEFAULT);\n',
    ),
    (SETTINGS_LIST, GOOGLE_HEADING, ""),
    (SETTINGS_LIST, GOOGLE_ROW, SUGGESTIONS_ROW),
    (SETTINGS_LIST, 'android:key="basics_section"\n        android:order="5"', 'android:key="basics_section"\n        android:order="4"'),
    (SETTINGS_LIST, 'android:key="search_engine"\n        android:order="6"', 'android:key="search_engine"\n        android:order="5"'),
    (
        SETTINGS,
        "        if (shouldShowSignInPref(getProfile())) {\n            addPreferenceIfAbsent(PREF_SIGN_IN);\n        } else {\n            removePreferenceIfPresent(PREF_SIGN_IN);\n        }\n",
        "        removePreferenceIfPresent(PREF_SIGN_IN);\n",
    ),
    (SUGGESTIONS, "getString(R.string.prefs_google_services)", "getString(R.string.kite_suggestions)"),
    (
        SUGGESTIONS,
        "        updatePreferences();\n    }\n\n    @Override\n    public MonotonicObservableSupplier<String> getPageTitle() {\n",
        ONLY_SUGGESTIONS,
    ),
    (
        *no_search_result("!shouldShowAllowSignIn(profile)", "PREF_ALLOW_SIGNIN")[:2],
        no_search_result("", "PREF_ALLOW_SIGNIN")[2]
        + no_search_result("", "PREF_USAGE_AND_CRASH_REPORTING")[2]
        + no_search_result("", "PREF_URL_KEYED_ANONYMIZED_DATA")[2],
    ),
    no_search_result("!shouldShowContextualSearch()", "PREF_CONTEXTUAL_SEARCH"),
    no_search_result("!shouldShowPriceTrackingAnnotations(profile)", "PREF_PRICE_TRACKING_ANNOTATIONS"),
    no_search_result("!shouldShowPriceNotificationSection(profile)", "PREF_PRICE_NOTIFICATION_SECTION"),
    no_search_result("!shouldShowUsageStatsReporting(UserPrefs.get(profile))", "PREF_USAGE_STATS_REPORTING"),
    (DEVELOPER, "        if (VersionConstants.CHANNEL <= Channel.DEV) return true;\n", ""),
    (
        PRIVACY,
        "        if (getProfile().isChild()\n                || ManagedBrowserUtils.isBrowserManaged(getProfile())\n                || ManagedBrowserUtils.isProfileManaged(getProfile())) {\n            getPreferenceScreen().removePreference(privacyGuidePreference);\n        }\n",
        "        getPreferenceScreen().removePreference(privacyGuidePreference);\n",
    ),
    (
        PRIVACY,
        "        passwordLeakTogglePref.setOnPreferenceChangeListener(this);\n",
        "        passwordLeakTogglePref.setOnPreferenceChangeListener(this);\n        passwordLeakTogglePref.setVisible(false);\n",
    ),
    (PRIVACY, "syncAndServicesLink.setSummary(buildFooterString());", "syncAndServicesLink.setVisible(false);"),
    (
        PRIVACY,
        "                    String frag = PrivacySettings.class.getName();\n\n",
        "                    String frag = PrivacySettings.class.getName();\n                    indexData.removeEntry(getUniqueId(PREF_PRIVACY_GUIDE));\n\n",
    ),
    (
        PRIVACY,
        "indexData.removeEntry(getUniqueId(PREF_PRIVACY_GUIDE));\n\n",
        "indexData.removeEntry(getUniqueId(PREF_PRIVACY_GUIDE));\n\n                    indexData.removeEntry(getUniqueId(PREF_PASSWORD_LEAK_DETECTION));\n",
    ),
    (TAB_NAME, "    void updateTitle(String title) {\n", KITE_TAB_NAME),
    (
        REPORTS,
        "        return mPrefs.readBoolean(\n                ChromePreferenceKeys.PRIVACY_METRICS_REPORTING_PERMITTED_BY_POLICY, true);\n",
        "        return false;\n",
    ),
    (
        REPORTS,
        "        return mPrefs.readBoolean(\n                ChromePreferenceKeys.PRIVACY_METRICS_REPORTING_PERMITTED_BY_USER, false);\n",
        "        return false;\n",
    ),
]


def read(path):
    return path.read_text(encoding="utf-8")


def write(path, text):
    if read(path) != text:
        path.write_text(text, encoding="utf-8", newline="\n")


def edit(src, name, old, new):
    text = read(src / name)
    if new in text and (old in new or old not in text):
        return
    if text.count(old) != 1:
        raise LeftoverError(f"{name} changed; expected once: {old.strip()[:80]}")
    write(src / name, text.replace(old, new, 1))


def open_kite_help(src):
    text, found = HELP_ADDRESS.subn(r'\1"' + json.loads(read(KITE / "brand.json"))["siteUrl"] + '/docs"', read(src / HELP))
    if found != 1:
        raise LeftoverError("HelpAndFeedbackLauncherImpl.java has no help address")
    direct = HELP_START + "        launchFallbackSupportUri(activity);\n    }\n"
    if direct not in text:
        text, found = HELP_REPORT.subn(direct, text)
        if found != 1:
            raise LeftoverError("HelpAndFeedbackLauncherImpl.java changed; review the help page")
    write(src / HELP, text)


def use_kite_pictures(src, ours, folder, name):
    for picture in sorted((KITE / "engine/kite/android" / ours).glob("*.png")):
        target = src / folder / f"drawable-{picture.stem}" / name
        if not target.is_file():
            raise LeftoverError(f"missing {target}")
        if target.read_bytes() != picture.read_bytes():
            shutil.copyfile(picture, target)


def drop_account_permissions(src):
    text = read(src / MANIFEST)
    for name in ACCOUNT_PERMISSIONS:
        text = re.sub(rf'    <uses-permission android:name="{re.escape(name)}" ?/>\n', "", text)
        if f'"{name}"' in text:
            raise LeftoverError(f"AndroidManifest.xml still asks for {name}")
    write(src / MANIFEST, text)


def use_kite_version(src, channel):
    version = read(KITE / "engine/version.txt").strip()
    core = version.split("-")[0]
    name = {"stable": core, "beta": version}.get(channel, f"{core}-{channel}")
    text, found = re.subn(r"  chrome_version_name = (chrome_version_full|\"[^\"]*\")\n", f'  chrome_version_name = "{name}"\n', read(src / VERSION))
    if found != 1:
        raise LeftoverError("version.gni changed; review the version name")
    write(src / VERSION, text)
    return name


def remove(src):
    channel = os.environ["KITE_CHANNEL"]
    product = json.loads(read(KITE / "brand.json"))["channels"][channel]["name"]
    kite_features.no_gemini(src)
    kite_address.apply_android(src)
    for name, old, new in EDITS:
        edit(src, name, old, new)
    write(src / SITES, json.dumps(FIRST_SITES, indent=4) + "\n")
    open_kite_help(src)
    use_kite_pictures(src, "favicon", TAB_ICONS, "chromelogo16.png")
    use_kite_pictures(src, "crash", CRASH_PICTURES, "sad_tab.png")
    drop_account_permissions(src)
    version = use_kite_version(src, channel)
    renamed = strings.rebrand_android(src, product)
    return f"{product} {version}: {renamed} texts renamed, Gemini, sign-in, Google's site list and account permissions removed, settings and addresses say Kite"
