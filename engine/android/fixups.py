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


FIXUPS = [circular_includes_on_android, search_engine_suggestions, removed_download_scanner]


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
