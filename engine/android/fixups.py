import sys
from pathlib import Path


class FixupError(Exception):
    pass


ANDROID_SB_TARGET = '"//chrome/browser/ui/android/safe_browsing:safe_browsing"'


def circular_includes_on_android(src):
    path = src / "chrome/browser/safe_browsing/BUILD.gn"
    text = path.read_text(encoding="utf-8")
    addition = f"    allow_circular_includes_from +=\n        [ {ANDROID_SB_TARGET} ]"
    guarded = (
        "    if (defined(allow_circular_includes_from)) {\n"
        f"      allow_circular_includes_from += [ {ANDROID_SB_TARGET} ]\n"
        "    } else {\n"
        f"      allow_circular_includes_from = [ {ANDROID_SB_TARGET} ]\n"
        "    }"
    )
    if guarded in text:
        return "already guarded"
    if text.count(addition) != 1:
        raise FixupError("chrome/browser/safe_browsing/BUILD.gn changed; review the Android circular include fix-up")
    path.write_text(text.replace(addition, guarded, 1), encoding="utf-8")
    return "guarded the Android circular include list, which the safe browsing removal patches leave undefined"


SEARCH_ENGINE_CALLS = [
    (
        "regulatory_api_turl->keyword(), regulatory_api_turl->url());",
        "regulatory_api_turl->keyword(), regulatory_api_turl->url(),\n          regulatory_api_turl->suggestions_url());",
    ),
    (
        "ResetTemplateURL(template_url, short_name, new_keyword,\n                                          search_url);",
        "ResetTemplateURL(template_url, short_name, new_keyword,\n                                          search_url,\n"
        "                                          template_url->suggestions_url());",
    ),
]


def search_engine_suggestions(src):
    header = (src / "components/search_engines/template_url_service.h").read_text(encoding="utf-8")
    if "const std::string& suggestions_url" not in header:
        return "not needed"
    path = src / "components/search_engines/android/template_url_service_android.cc"
    text = path.read_text(encoding="utf-8")
    for old, new in SEARCH_ENGINE_CALLS:
        if new in text:
            continue
        if text.count(old) != 1:
            raise FixupError("template_url_service_android.cc changed; review the suggestions address fix-up")
        text = text.replace(old, new, 1)
    if text == path.read_text(encoding="utf-8"):
        return "already kept"
    path.write_text(text, encoding="utf-8")
    return "kept each engine's suggestions address when Android edits it"


SCAN_LOG = "#if !BUILDFLAG(IS_IOS)\n  safe_browsing::WebUIContentInfoSingleton::GetInstance()\n"
SCAN_LOG_WHEN_PRESENT = SCAN_LOG.replace("!BUILDFLAG(IS_IOS)", "BUILDFLAG(SAFE_BROWSING_DOWNLOAD_PROTECTION)")


def removed_download_scanner(src):
    path = src / "components/enterprise/connectors/core/cloud_content_scanning/cloud_binary_upload_service_base.cc"
    text = path.read_text(encoding="utf-8")
    if SCAN_LOG_WHEN_PRESENT in text:
        return "already skipped"
    if text.count(SCAN_LOG) != 1:
        raise FixupError("cloud_binary_upload_service_base.cc changed; review the download scanner fix-up")
    path.write_text(text.replace(SCAN_LOG, SCAN_LOG_WHEN_PRESENT, 1), encoding="utf-8")
    return "skipped the log of the download scanner, which the safe browsing removal patches take out"


DOWNLOAD = "chrome/browser/download"

DEEP_SCAN = """  // Skip obfuscation if there are no matching connector policies and for
  // report-only scans.
  Profile* profile = Profile::FromBrowserContext(
      content::DownloadItemUtils::GetBrowserContext(item));
  if (profile) {
    auto settings = safe_browsing::ShouldUploadBinaryForDeepScanning(item);
    if (settings.has_value() &&
        settings.value().block_until_verdict ==
            enterprise_connectors::BlockUntilVerdict::kBlock) {
      if (!item->GetUserData(
              enterprise_obfuscation::DownloadObfuscationData::kUserDataKey)) {
        item->SetUserData(
            enterprise_obfuscation::DownloadObfuscationData::kUserDataKey,
            std::make_unique<enterprise_obfuscation::DownloadObfuscationData>(
                true));
      }
      return true;
    }
  }
"""
SHOWN_PREFS = """  content::BrowserContext* browser_context = web_contents->GetBrowserContext();
  PrefService* prefs = Profile::FromBrowserContext(browser_context)->GetPrefs();
"""
SHOWN_ORIGINAL = "#if BUILDFLAG(IS_ANDROID)\n  safe_browsing::NotificationContentDetectionUkmUtil::\n"

WITHOUT_SAFE_BROWSING = [
    (
        f"{DOWNLOAD}/chrome_download_manager_delegate.cc",
        DEEP_SCAN,
        "#if BUILDFLAG(SAFE_BROWSING_DOWNLOAD_PROTECTION)\n" + DEEP_SCAN + "#endif\n",
    ),
    (
        f"{DOWNLOAD}/download_target_determiner.cc",
        '#include "extensions/browser/extension_util.h"\n',
        "#if BUILDFLAG(ENABLE_EXTENSIONS_CORE)\n#include \"extensions/browser/extension_util.h\"\n#endif\n",
    ),
    (
        f"{DOWNLOAD}/download_ui_safe_browsing_util.cc",
        '#include "base/metrics/histogram_functions.h"\n',
        '#include "base/files/file_path.h"\n#include "base/metrics/histogram_functions.h"\n',
    ),
    (
        "chrome/browser/enterprise/connectors/analysis/content_analysis_delegate.cc",
        "  return GetBinaryUploadServiceForConnector(profile_, data_.settings);\n",
        "  return nullptr;\n",
    ),
    ("chrome/browser/interstitials/enterprise_util.cc", SHOWN_PREFS, ""),
    (
        "chrome/browser/interstitials/enterprise_util.cc",
        "      prefs->GetBoolean(prefs::kSafeBrowsingProceedAnywayDisabled),\n",
        "      false,\n",
    ),
    (
        "chrome/browser/notifications/persistent_notification_handler.cc",
        SHOWN_ORIGINAL,
        SHOWN_ORIGINAL.replace("(IS_ANDROID)", "(IS_ANDROID) && BUILDFLAG(SAFE_BROWSING_AVAILABLE)"),
    ),
]


def removed_safe_browsing(src):
    changed = 0
    for name, old, new in WITHOUT_SAFE_BROWSING:
        path = src / name
        text = path.read_text(encoding="utf-8")
        if (new and new in text) or (not new and old not in text):
            continue
        if text.count(old) != 1:
            raise FixupError(f"{name} changed; review the fix-up for the removed safe browsing")
        path.write_text(text.replace(old, new, 1), encoding="utf-8")
        changed += 1
    return f"left out what needs safe browsing in {changed} places"


PING = "chrome/browser/android/rlz/rlz_ping_handler.cc"
PING_STARTS = "  callback_ = std::move(callback);\n"
PING_ENDS = "void RlzPingHandler::OnSimpleLoaderComplete(\n"
NO_PING = "  std::move(callback).Run(false);\n  delete this;\n}\n\n"
PING_VALUES = [
    "constexpr int kMaxRetries = 10;\n\n",
    'namespace {\nconst char kProtocolCgiVariable[] = "rep";\n}\n\n',
]


def no_revenue_pings(src):
    path = src / PING
    text = path.read_text(encoding="utf-8")
    if PING_STARTS not in text and NO_PING in text:
        return "already removed"
    if any(text.count(part) != 1 for part in [PING_STARTS, PING_ENDS, *PING_VALUES]):
        raise FixupError("rlz_ping_handler.cc changed; review the removal of the revenue pings")
    text = text[: text.index(PING_STARTS)] + NO_PING + text[text.index(PING_ENDS) :]
    for part in PING_VALUES:
        text = text.replace(part, "", 1)
    path.write_text(text, encoding="utf-8")
    return "removed the revenue pings to Google"


FIXUPS = [
    circular_includes_on_android,
    search_engine_suggestions,
    removed_download_scanner,
    removed_safe_browsing,
    no_revenue_pings,
]


def main():
    if len(sys.argv) != 2:
        print("usage: fixups.py <chromium src>", file=sys.stderr)
        return 2
    src = Path(sys.argv[1])
    try:
        for fixup in FIXUPS:
            print(f"{fixup.__name__}: {fixup(src)}")
    except FixupError as error:
        print(f"::error title=Android fix-up::{error}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
