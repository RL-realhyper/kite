#include "chrome/browser/kite/farbling_key.h"

#include <memory>
#include <string>
#include <utility>
#include <vector>

#include "base/command_line.h"
#include "base/strings/string_util.h"
#include "base/supports_user_data.h"
#include "base/unguessable_token.h"
#include "base/values.h"
#include "chrome/browser/content_settings/host_content_settings_map_factory.h"
#include "chrome/browser/profiles/profile.h"
#include "components/content_settings/core/browser/host_content_settings_map.h"
#include "components/content_settings/core/common/content_settings.h"
#include "components/content_settings/core/common/content_settings_types.h"
#include "components/prefs/pref_service.h"

namespace kite {

namespace {

constexpr char kKeySwitch[] = "kite-farbling";
constexpr char kSkipSwitch[] = "kite-farbling-skip";
constexpr size_t kMostSkippedSites = 100;

const char kKeyName[] = "kite-farbling-key";

class SessionKey : public base::SupportsUserData::Data {
 public:
  const std::string& value() const { return value_; }

 private:
  const std::string value_ = base::UnguessableToken::Create().ToString();
};

const std::string& KeyFor(Profile* profile) {
  if (!profile->GetUserData(kKeyName)) {
    profile->SetUserData(kKeyName, std::make_unique<SessionKey>());
  }
  return static_cast<SessionKey*>(profile->GetUserData(kKeyName))->value();
}

}  // namespace

void AddFarblingSwitches(Profile* profile, base::CommandLine* command_line) {
  if (!profile->GetPrefs()->GetBoolean(kFarblingPrefName)) {
    return;
  }
  command_line->AppendSwitchASCII(kKeySwitch, KeyFor(profile));
  std::vector<std::string> skipped;
  for (const ContentSettingPatternSource& rule :
       HostContentSettingsMapFactory::GetForProfile(profile)
           ->GetSettingsForOneType(ContentSettingsType::ADS)) {
    const std::string host = rule.primary_pattern.GetHost();
    if (!host.empty() && rule.GetContentSetting() == CONTENT_SETTING_ALLOW &&
        skipped.size() < kMostSkippedSites) {
      skipped.push_back(host);
    }
  }
  for (const auto [host, off] :
       profile->GetPrefs()->GetDict(kFarblingOffPrefName)) {
    if (skipped.size() < kMostSkippedSites) {
      skipped.push_back(host);
    }
  }
  if (!skipped.empty()) {
    command_line->AppendSwitchASCII(kSkipSwitch,
                                    base::JoinString(skipped, ","));
  }
}

}  // namespace kite
