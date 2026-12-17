#include "chrome/browser/importer/kite_browser_profiles.h"

#include <stdint.h>

#include <memory>
#include <optional>
#include <string>
#include <utility>

#include "base/base_paths.h"
#include "base/files/file_path.h"
#include "base/files/file_util.h"
#include "base/json/json_reader.h"
#include "base/location.h"
#include "base/path_service.h"
#include "base/strings/utf_string_conversions.h"
#include "base/threading/scoped_blocking_call.h"
#include "base/values.h"
#include "build/build_config.h"
#include "chrome/common/chrome_paths.h"

#if BUILDFLAG(IS_LINUX)
#include "base/environment.h"
#include "base/nix/xdg_util.h"
#endif

namespace kite {

namespace {

using user_data_importer::SourceProfile;

struct BrowserFolder {
  const char* name;
  int base;
  const char* path;
};

#if BUILDFLAG(IS_WIN)
constexpr BrowserFolder kBrowserFolders[] = {
    {"Google Chrome", base::DIR_LOCAL_APP_DATA, "Google/Chrome/User Data"},
    {"Microsoft Edge", base::DIR_LOCAL_APP_DATA, "Microsoft/Edge/User Data"},
    {"Brave", base::DIR_LOCAL_APP_DATA,
     "BraveSoftware/Brave-Browser/User Data"},
    {"Vivaldi", base::DIR_LOCAL_APP_DATA, "Vivaldi/User Data"},
    {"Opera", base::DIR_ROAMING_APP_DATA, "Opera Software/Opera Stable"},
    {"Chromium", base::DIR_LOCAL_APP_DATA, "Chromium/User Data"},
};
#elif BUILDFLAG(IS_MAC)
constexpr BrowserFolder kBrowserFolders[] = {
    {"Google Chrome", base::DIR_APP_DATA, "Google/Chrome"},
    {"Microsoft Edge", base::DIR_APP_DATA, "Microsoft Edge"},
    {"Brave", base::DIR_APP_DATA, "BraveSoftware/Brave-Browser"},
    {"Vivaldi", base::DIR_APP_DATA, "Vivaldi"},
    {"Opera", base::DIR_APP_DATA, "com.operasoftware.Opera"},
    {"Chromium", base::DIR_APP_DATA, "Chromium"},
};
#else
struct SettingsFolder {
  const char* name;
  const char* path;
};

constexpr SettingsFolder kSettingsFolders[] = {
    {"Google Chrome", "google-chrome"},
    {"Microsoft Edge", "microsoft-edge"},
    {"Brave", "BraveSoftware/Brave-Browser"},
    {"Vivaldi", "vivaldi"},
    {"Opera", "opera"},
    {"Chromium", "chromium"},
};

constexpr BrowserFolder kBrowserFolders[] = {
    {"Google Chrome", base::DIR_HOME,
     ".var/app/com.google.Chrome/config/google-chrome"},
    {"Microsoft Edge", base::DIR_HOME,
     ".var/app/com.microsoft.Edge/config/microsoft-edge"},
    {"Brave", base::DIR_HOME,
     ".var/app/com.brave.Browser/config/BraveSoftware/Brave-Browser"},
    {"Brave", base::DIR_HOME,
     "snap/brave/current/.config/BraveSoftware/Brave-Browser"},
    {"Chromium", base::DIR_HOME, ".var/app/org.chromium.Chromium/config/chromium"},
    {"Chromium", base::DIR_HOME, "snap/chromium/common/chromium"},
};
#endif

uint16_t ItemsIn(const base::FilePath& folder) {
  uint16_t items = user_data_importer::NONE;
  if (base::PathExists(folder.AppendASCII("Bookmarks")) ||
      base::PathExists(folder.AppendASCII("AccountBookmarks"))) {
    items |= user_data_importer::FAVORITES;
  }
  if (base::PathExists(folder.AppendASCII("History"))) {
    items |= user_data_importer::HISTORY;
  }
  if (base::PathExists(folder.AppendASCII("Web Data"))) {
    items |= user_data_importer::SEARCH_ENGINES;
  }
  return items;
}

void AddProfile(const char* browser,
                const base::FilePath& folder,
                const std::u16string& profile_name,
                std::vector<SourceProfile>* found) {
  const uint16_t items = ItemsIn(folder);
  if (items == user_data_importer::NONE) {
    return;
  }
  SourceProfile source;
  source.importer_name = base::ASCIIToUTF16(browser);
  source.importer_type = user_data_importer::TYPE_CHROMIUM;
  source.source_path = folder;
  source.services_supported = items;
  source.profile = profile_name;
  found->push_back(std::move(source));
}

std::optional<base::DictValue> ReadLocalState(const base::FilePath& folder) {
  std::string text;
  if (!base::ReadFileToString(folder.AppendASCII("Local State"), &text)) {
    return std::nullopt;
  }
  return base::JSONReader::ReadDict(text, base::JSON_PARSE_RFC);
}

std::vector<SourceProfile> ProfilesIn(const char* browser,
                                      const base::FilePath& folder) {
  std::vector<SourceProfile> found;
  std::optional<base::DictValue> state = ReadLocalState(folder);
  const base::DictValue* names =
      state ? state->FindDictByDottedPath("profile.info_cache") : nullptr;
  if (names) {
    for (const auto [key, details] : *names) {
      const base::FilePath name = base::FilePath::FromUTF8Unsafe(key);
      if (name != name.BaseName() || name.ReferencesParent()) {
        continue;
      }
      const std::string* shown =
          details.is_dict() ? details.GetDict().FindString("name") : nullptr;
      AddProfile(browser, folder.Append(name),
                 base::UTF8ToUTF16(shown ? *shown : key), &found);
    }
  }
  if (found.empty()) {
    AddProfile(browser, folder.AppendASCII("Default"), std::u16string(),
               &found);
  }
  if (found.empty()) {
    AddProfile(browser, folder, std::u16string(), &found);
  }
  if (found.size() == 1) {
    found.front().profile.clear();
  }
  return found;
}

void AddBrowser(const char* browser,
                const base::FilePath& folder,
                std::vector<SourceProfile>* profiles) {
  base::FilePath own_folder;
  if (base::PathService::Get(chrome::DIR_USER_DATA, &own_folder) &&
      own_folder == folder) {
    return;
  }
  if (!base::DirectoryExists(folder)) {
    return;
  }
  for (SourceProfile& profile : ProfilesIn(browser, folder)) {
    profiles->push_back(std::move(profile));
  }
}

}  // namespace

void DetectChromiumBrowsers(std::vector<SourceProfile>* profiles) {
  base::ScopedBlockingCall scoped_blocking_call(FROM_HERE,
                                                base::BlockingType::MAY_BLOCK);
#if BUILDFLAG(IS_LINUX)
  std::unique_ptr<base::Environment> environment = base::Environment::Create();
  const base::FilePath settings = base::nix::GetXDGDirectory(
      environment.get(), base::nix::kXdgConfigHomeEnvVar,
      base::nix::kDotConfigDir);
  for (const SettingsFolder& browser : kSettingsFolders) {
    AddBrowser(browser.name, settings.AppendASCII(browser.path), profiles);
  }
#endif
  for (const BrowserFolder& browser : kBrowserFolders) {
    base::FilePath base_folder;
    if (base::PathService::Get(browser.base, &base_folder)) {
      AddBrowser(browser.name,
                 base_folder.AppendASCII(browser.path).NormalizePathSeparators(),
                 profiles);
    }
  }
}

}  // namespace kite
