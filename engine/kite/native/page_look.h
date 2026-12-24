#ifndef CONTENT_BROWSER_WEBUI_KITE_PAGE_LOOK_H_
#define CONTENT_BROWSER_WEBUI_KITE_PAGE_LOOK_H_

#include <string>
#include <string_view>

#include "base/containers/fixed_flat_set.h"
#include "base/strings/strcat.h"

namespace kite {

inline bool HasItsOwnLook(std::string_view page) {
  static constexpr auto kPages = base::MakeFixedFlatSet<std::string_view>({
      "actor-overlay",
      "batch-upload",
      "bookmarks",
      "chrome-signin",
      "cross-device-signin-qr-bubble",
      "default-browser",
      "default-browser-modal",
      "devtools",
      "dino",
      "extensions",
      "extensions-zero-state",
      "glic",
      "history",
      "history-sync-optin",
      "intro",
      "kite",
      "managed-user-profile-notice",
      "new-tab-page",
      "new-tab-page-third-party",
      "newtab",
      "newtab-footer",
      "password-manager",
      "print",
      "profile-customization",
      "resources",
      "settings",
      "signin-dice-web-intercept.top-chrome",
      "signin-email-confirmation",
      "signin-error",
      "signout-confirmation",
      "skills",
      "sync-confirmation",
      "tab-strip.top-chrome",
      "theme",
      "view-cert",
      "watermark",
  });
  return page.find(':') != std::string_view::npos ||
         page.ends_with(".top-chrome") || kPages.contains(page);
}

inline bool FillsTheWindow(std::string_view page) {
  static constexpr auto kPages = base::MakeFixedFlatSet<std::string_view>({
      "app-settings",
      "apps",
      "autofill-internals",
      "bluetooth-internals",
      "browser-switch",
      "certificate-manager",
      "connection-help",
      "connection-monitoring-detected",
      "device-log",
      "downloads",
      "feedback",
      "flags",
      "inspect",
      "management",
      "media-internals",
      "net-internals",
      "password-manager-internals",
      "policy",
      "process-internals",
      "profile-picker",
      "suggest-internals",
      "support-tool",
      "traces",
      "traces-internals",
      "tracing",
      "updater",
      "version",
      "webnn-internals",
  });
  return kPages.contains(page);
}

inline std::string AddPageLook(std::string_view page, std::string_view html) {
  constexpr std::string_view kLook =
      "<link rel=\"stylesheet\" href=\"chrome://theme/colors.css?sets=ui\">"
      "<link rel=\"stylesheet\" href=\"chrome://resources/css/kite_pages.css\">";
  constexpr std::string_view kReport = "<meta name=\"kite-report\">";
  const std::string_view report =
      FillsTheWindow(page) ? std::string_view() : kReport;
  const size_t head_end = html.find("</head>");
  if (head_end == std::string_view::npos) {
    return html.find("<html") == std::string_view::npos
               ? std::string(html)
               : base::StrCat({html, report, kLook});
  }
  return base::StrCat(
      {html.substr(0, head_end), report, kLook, html.substr(head_end)});
}

}  // namespace kite

#endif  // CONTENT_BROWSER_WEBUI_KITE_PAGE_LOOK_H_
