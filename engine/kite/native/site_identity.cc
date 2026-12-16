#include "chrome/browser/kite/site_identity.h"

#include <algorithm>

#include "base/values.h"
#include "chrome/browser/profiles/profile.h"
#include "components/prefs/pref_service.h"
#include "content/public/browser/navigation_handle.h"
#include "content/public/browser/web_contents.h"
#include "third_party/blink/public/common/user_agent/user_agent_metadata.h"
#include "url/gurl.h"

namespace kite {

namespace {

std::string UserAgentFor(content::WebContents* contents, const GURL& url) {
  if (!url.SchemeIsHTTPOrHTTPS()) {
    return std::string();
  }
  Profile* profile =
      Profile::FromBrowserContext(contents->GetBrowserContext());
  const base::DictValue& rules =
      profile->GetPrefs()->GetDict(kSiteIdentityPrefName);
  if (rules.empty()) {
    return std::string();
  }
  std::string_view host = url.host();
  while (!host.empty()) {
    const base::DictValue* rule = rules.FindDict(host);
    const std::string* value = rule ? rule->FindString("value") : nullptr;
    if (value && IsValidUserAgent(*value)) {
      return *value;
    }
    const size_t dot = host.find('.');
    if (dot == std::string_view::npos) {
      break;
    }
    host.remove_prefix(dot + 1);
  }
  return std::string();
}

}  // namespace

bool IsValidUserAgent(std::string_view value) {
  return !value.empty() && value.size() <= kMaxUserAgentLength &&
         std::ranges::all_of(
             value, [](char c) { return c >= 0x20 && c <= 0x7e; });
}

SiteIdentity::SiteIdentity(content::WebContents* contents)
    : content::WebContentsObserver(contents),
      content::WebContentsUserData<SiteIdentity>(*contents) {}

SiteIdentity::~SiteIdentity() = default;

void SiteIdentity::DidStartNavigation(content::NavigationHandle* handle) {
  if (!handle->IsInPrimaryMainFrame() || handle->IsSameDocument()) {
    return;
  }
  const std::string user_agent =
      UserAgentFor(web_contents(), handle->GetURL());
  if (!user_agent.empty()) {
    web_contents()->SetUserAgentOverride(
        blink::UserAgentOverride::UserAgentOnly(user_agent),
        /*override_in_new_tabs=*/false);
    handle->SetIsOverridingUserAgent(true);
    active_ = true;
  } else if (active_) {
    handle->SetIsOverridingUserAgent(false);
    active_ = false;
  }
}

WEB_CONTENTS_USER_DATA_KEY_IMPL(SiteIdentity);

}  // namespace kite
