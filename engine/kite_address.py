import kite_features as features

FIXER = "components/url_formatter/url_fixer"
INPUT = "components/omnibox/browser/autocomplete_input.cc"
STATUS = "chrome/browser/ui/views/status_bubble_views.cc"

DECLARED = "// Converts |text| to a fixed-up URL, allowing it to be a relative path on the\n"
SHOWN = "std::u16string ShowKiteAddress(const std::u16string& text);\n\n"
DEPTH = "const size_t kMaxFixupURLDepth = 16;\n"
NAMES = """const size_t kMaxFixupURLDepth = 16;
constexpr std::string_view kKiteScheme = "kite";
constexpr std::string_view kKitePages[] = {
    "downloads", "files", "scratchpad", "settings", "shield",
    "sync",      "vpn",   "welcome",    "workspaces"};
"""
KNOWN = """  // Proceed with about, chrome, and devtools schemes,
  // but not file or nonstandard schemes.
"""
TAKEN = """  if (scheme == kKiteScheme) {
    scheme = kChromeUIScheme;
  }

"""
FIX = "GURL FixupURLInternal(const std::string& text,\n"
REAL = """std::string RealKiteAddress(std::string_view text) {
  text.remove_prefix(kKiteScheme.size() + 1);
  text.remove_prefix(std::min(text.find_first_not_of('/'), text.size()));
  const size_t end = std::min(text.find_first_of("/?#"), text.size());
  std::string host = base::ToLowerASCII(text.substr(0, end));
  std::string_view rest = text.substr(end);
  if (host.empty()) {
    host = "newtab";
  } else if (host == "passwords") {
    host = "password-manager";
  } else if (host == "password-lock") {
    return base::StrCat({"chrome://kite/passwords", rest});
  }
  const bool is_whole_page =
      rest.empty() || rest == "/" || rest[0] == '#' || rest[0] == '?';
  if (is_whole_page && std::ranges::contains(kKitePages, host)) {
    return base::StrCat(
        {"chrome://kite/", host, rest == "/" ? std::string_view() : rest});
  }
  return base::StrCat({"chrome://", host, rest});
}

"""
SEGMENTED = """  // Segment the URL.
  url::Parsed parts;
  std::string scheme(SegmentURLInternal(&trimmed, &parts));
"""
KITE_FIRST = """  if (base::StartsWith(trimmed, base::StrCat({kKiteScheme, ":"}),
                       base::CompareCase::INSENSITIVE_ASCII)) {
    return GURL(RealKiteAddress(trimmed));
  }

"""
FIXED = "GURL FixupURL(const std::string& text, const std::string& desired_tld) {\n"
SHOW = """std::u16string ShowKiteAddress(const std::u16string& text) {
  constexpr std::pair<std::u16string_view, std::u16string_view> kShown[] = {
      {u"chrome://kite/passwords", u"kite://password-lock"},
      {u"chrome://kite/", u"kite://"},
      {u"chrome://password-manager", u"kite://passwords"},
      {u"chrome://", u"kite://"}};
  for (const auto& [real, shown] : kShown) {
    if (text.starts_with(real)) {
      return base::StrCat(
          {shown, std::u16string_view(text).substr(real.size())});
    }
  }
  return text;
}

"""
MEANING = """  if (!url_formatter::CanStripTrailingSlash(url))
    return formatted_url;
"""
KITE_MEANING = """  if (!offset && url.SchemeIs("chrome")) {
    return url_formatter::ShowKiteAddress(formatted_url);
  }
"""


def understand_kite(src):
    header = src / f"{FIXER}.h"
    code = src / f"{FIXER}.cc"
    features.replace_once(header, DECLARED, SHOWN + DECLARED)
    first = '#include "components/url_formatter/url_fixer.h"\n'
    features.replace_once(code, first, first + "\n#include <algorithm>\n#include <string_view>\n#include <utility>\n")
    for name in ("base/strings/strcat.h", "base/strings/string_util.h"):
        text = features.read(code)
        if f'#include "{name}"\n' not in text:
            at = text.index('#include "base/')
            features.write(code, text[:at] + f'#include "{name}"\n' + text[at:])
    features.replace_once(code, DEPTH, NAMES)
    features.replace_once(code, KNOWN, TAKEN + KNOWN)
    features.replace_once(code, FIX, REAL + FIX)
    features.replace_once(code, SEGMENTED, KITE_FIRST + SEGMENTED)
    features.replace_once(code, FIXED, SHOW + FIXED)


def show_typed(src):
    typed = src / INPUT
    if '#include "components/url_formatter/url_fixer.h"\n' not in features.read(typed):
        raise features.FeatureError("the address input no longer uses the address fixer")
    features.replace_once(typed, MEANING, KITE_MEANING + MEANING)


def show_links(src):
    status = src / STATUS
    features.add_include(status, "chrome/browser/ui/views/status_bubble_views.h", "components/url_formatter/url_fixer.h")
    text = features.read(status)
    if "ShowKiteAddress" in text:
        return
    start = "url_formatter::ElideUrl("
    if text.count(start) != 5:
        raise features.FeatureError("the link preview changed")
    parts = text.split(start)
    shown = [parts[0]]
    for part in parts[1:]:
        end = part.index(");\n")
        shown.append(part[:end] + "));\n" + part[end + 3 :])
    features.write(status, ("url_formatter::ShowKiteAddress(\n          " + start).join(shown))


def apply_android(src):
    understand_kite(src)
    show_typed(src)


def apply(src):
    apply_android(src)
    show_links(src)
