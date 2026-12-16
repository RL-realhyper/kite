#include "chrome/browser/kite/link_cleaner.h"

#include <algorithm>
#include <string>
#include <string_view>
#include <vector>

#include "base/containers/fixed_flat_set.h"
#include "base/strings/string_split.h"
#include "base/strings/string_util.h"
#include "chrome/browser/content_settings/host_content_settings_map_factory.h"
#include "chrome/browser/profiles/profile.h"
#include "components/content_settings/core/browser/host_content_settings_map.h"
#include "components/content_settings/core/common/content_settings.h"
#include "components/content_settings/core/common/content_settings_types.h"
#include "components/prefs/pref_service.h"
#include "net/base/registry_controlled_domains/registry_controlled_domain.h"
#include "net/http/http_request_headers.h"
#include "services/network/public/cpp/resource_request.h"
#include "url/origin.h"

namespace kite {

namespace {

constexpr size_t kLongestName = 32;

constexpr auto kTrackingNames = base::MakeFixedFlatSet<std::string_view>({
    "__hsfp",          "__hssc",         "__hstc",
    "_branch_match_id", "_hsenc",        "_hsmi",
    "_openstat",       "dclid",          "epik",
    "fbclid",          "gad_campaignid", "gad_source",
    "gbraid",          "gclid",          "gclsrc",
    "hsctatracking",   "igsh",           "igshid",
    "li_fat_id",       "mc_cid",         "mc_eid",
    "mkt_tok",         "ml_subscriber",  "ml_subscriber_hash",
    "msclkid",         "oly_anon_id",    "oly_enc_id",
    "rb_clickid",      "sccid",          "srsltid",
    "ttclid",          "twclid",         "vero_conv",
    "vero_id",         "wbraid",         "wickedid",
    "yclid",           "ysclid",
});

bool IsTracking(std::string_view parameter) {
  const std::string_view name = parameter.substr(0, parameter.find('='));
  if (name.empty() || name.size() > kLongestName) {
    return false;
  }
  const std::string lower = base::ToLowerASCII(name);
  return lower.starts_with("utm_") || kTrackingNames.contains(lower);
}

bool IsWanted(Profile* profile, const GURL& url) {
  return profile->GetPrefs()->GetBoolean(kCleanLinksPrefName) &&
         HostContentSettingsMapFactory::GetForProfile(profile)
                 ->GetContentSetting(url, url, ContentSettingsType::ADS) !=
             CONTENT_SETTING_ALLOW;
}

}  // namespace

GURL CleanLink(const GURL& url) {
  if (!url.SchemeIsHTTPOrHTTPS() || !url.has_query() ||
      url.path().find("unsubscribe") != std::string_view::npos) {
    return url;
  }
  const std::string query(url.query());
  std::vector<std::string_view> parameters = base::SplitStringPiece(
      query, "&", base::KEEP_WHITESPACE, base::SPLIT_WANT_ALL);
  if (std::erase_if(parameters, IsTracking) == 0) {
    return url;
  }
  const std::string kept = base::JoinString(parameters, "&");
  GURL::Replacements change;
  if (kept.empty()) {
    change.ClearQuery();
  } else {
    change.SetQueryStr(kept);
  }
  const GURL clean = url.ReplaceComponents(change);
  return clean.is_valid() ? clean : url;
}

GURL CleanLinkFor(Profile* profile, const GURL& url) {
  return IsWanted(profile, url) ? CleanLink(url) : url;
}

LinkCleaner::LinkCleaner(const GURL& clean_url) : clean_url_(clean_url) {}

LinkCleaner::~LinkCleaner() = default;

std::unique_ptr<LinkCleaner> LinkCleaner::MaybeCreate(
    Profile* profile,
    const network::ResourceRequest& request) {
  if (!request.is_outermost_main_frame ||
      request.method != net::HttpRequestHeaders::kGetMethod) {
    return nullptr;
  }
  if (request.request_initiator &&
      net::registry_controlled_domains::SameDomainOrHost(
          request.url, *request.request_initiator,
          net::registry_controlled_domains::INCLUDE_PRIVATE_REGISTRIES)) {
    return nullptr;
  }
  const GURL clean = CleanLink(request.url);
  if (clean == request.url || !IsWanted(profile, request.url)) {
    return nullptr;
  }
  return std::make_unique<LinkCleaner>(clean);
}

void LinkCleaner::WillStartRequest(network::ResourceRequest* request,
                                   bool* defer) {
  request->url = clean_url_;
}

}  // namespace kite
