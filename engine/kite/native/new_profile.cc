#include "chrome/browser/kite/new_profile.h"

#include <optional>
#include <string>

#include "base/json/json_reader.h"
#include "base/strings/strcat.h"
#include "base/values.h"
#include "chrome/browser/first_run/kite_first_start.h"
#include "chrome/browser/profiles/profile.h"
#include "components/prefs/pref_service.h"

namespace kite {

namespace {

void Apply(PrefService* prefs,
           const base::DictValue& values,
           const std::string& folder) {
  for (const auto [key, value] : values) {
    const std::string name = base::StrCat({folder, key});
    const PrefService::Preference* pref = prefs->FindPreference(name);
    if (pref) {
      if (pref->GetType() == value.type() && !pref->HasUserSetting()) {
        prefs->Set(name, value.Clone());
      }
    } else if (value.is_dict()) {
      Apply(prefs, value.GetDict(), base::StrCat({name, "."}));
    }
  }
}

}  // namespace

void PrepareNewProfile(Profile* profile) {
  if (!profile->IsNewProfile() || profile->IsSystemProfile()) {
    return;
  }
  const std::optional<base::DictValue> defaults = base::JSONReader::ReadDict(
      first_run::kKiteFirstStart, base::JSON_PARSE_RFC);
  if (defaults) {
    Apply(profile->GetPrefs(), *defaults, std::string());
  }
}

}  // namespace kite
