#include "chrome/browser/ui/webui/kite/kite_profiles_handler.h"

#include <optional>
#include <string>
#include <utility>

#include "base/files/file_path.h"
#include "base/functional/bind.h"
#include "base/functional/callback_helpers.h"
#include "base/strings/string_util.h"
#include "base/strings/stringprintf.h"
#include "base/strings/utf_string_conversions.h"
#include "chrome/browser/browser_process.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/profiles/profile_attributes_entry.h"
#include "chrome/browser/profiles/profile_avatar_icon_util.h"
#include "chrome/browser/profiles/profile_manager.h"
#include "chrome/browser/profiles/profile_metrics.h"
#include "chrome/browser/profiles/profile_window.h"
#include "chrome/browser/profiles/profiles_state.h"
#include "chrome/browser/themes/theme_service.h"
#include "chrome/browser/themes/theme_service_factory.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/profiles/profile_colors_util.h"
#include "chrome/browser/ui/webui/profile_helper.h"
#include "content/public/browser/web_ui.h"
#include "third_party/skia/include/core/SkColor.h"
#include "ui/base/mojom/window_open_disposition.mojom.h"
#include "url/gurl.h"

namespace {

constexpr size_t kLongestName = 80;
constexpr char kWelcomePage[] = "chrome://kite/welcome";

ProfileAttributesStorage& Storage() {
  return g_browser_process->profile_manager()->GetProfileAttributesStorage();
}

std::string IdOf(const base::FilePath& path) {
  return path.BaseName().AsUTF8Unsafe();
}

std::string ColorOf(const ProfileAttributesEntry& entry) {
  const std::optional<ProfileThemeColors> colors =
      entry.GetProfileThemeColorsIfSet();
  if (!colors) {
    return std::string();
  }
  const SkColor color = colors->profile_color_seed;
  return base::StringPrintf("#%02X%02X%02X", SkColorGetR(color),
                            SkColorGetG(color), SkColorGetB(color));
}

void Welcome(BrowserWindowInterface* window) {
  if (window) {
    window->OpenGURL(GURL(kWelcomePage),
                     ui::mojom::WindowOpenDisposition::CURRENT_TAB);
  }
}

void OpenNew(SkColor color,
             base::OnceCallback<void(bool)> done,
             Profile* profile) {
  std::move(done).Run(profile != nullptr);
  if (!profile) {
    return;
  }
  if (ThemeService* theme = ThemeServiceFactory::GetForProfile(profile)) {
    theme->SetUserColor(color);
  }
  profiles::OpenBrowserWindowForProfile(
      base::BindOnce(&Welcome), /*always_create=*/true,
      /*is_new_profile=*/false, /*open_command_line_urls=*/false, profile);
}

}  // namespace

KiteProfilesHandler::KiteProfilesHandler() = default;

KiteProfilesHandler::~KiteProfilesHandler() = default;

base::FilePath KiteProfilesHandler::current() {
  return Profile::FromWebUI(web_ui())->GetOriginalProfile()->GetPath();
}

void KiteProfilesHandler::RegisterMessages() {
  const auto on = [this](const char* name,
                         void (KiteProfilesHandler::*handle)(
                             const base::ListValue&)) {
    web_ui()->RegisterMessageCallback(
        name, base::BindRepeating(handle, base::Unretained(this)));
  };
  on("kiteGetProfiles", &KiteProfilesHandler::HandleGet);
  on("kiteCreateProfile", &KiteProfilesHandler::HandleCreate);
  on("kiteOpenProfile", &KiteProfilesHandler::HandleOpen);
  on("kiteRemoveProfile", &KiteProfilesHandler::HandleRemove);
}

void KiteProfilesHandler::OnJavascriptAllowed() {
  if (!watching_.IsObserving()) {
    watching_.Observe(&Storage());
  }
}

void KiteProfilesHandler::OnJavascriptDisallowed() {
  watching_.Reset();
  weak_factory_.InvalidateWeakPtrs();
}

base::DictValue KiteProfilesHandler::Snapshot() {
  const base::FilePath here = current();
  base::ListValue items;
  for (const ProfileAttributesEntry* entry :
       Storage().GetAllProfilesAttributesSortedByLocalProfileNameWithCheck()) {
    if (entry->IsOmitted()) {
      continue;
    }
    base::DictValue item;
    item.Set("id", IdOf(entry->GetPath()));
    item.Set("name", base::UTF16ToUTF8(entry->GetLocalProfileName()));
    item.Set("color", ColorOf(*entry));
    item.Set("here", entry->GetPath() == here);
    items.Append(std::move(item));
  }
  base::DictValue result;
  result.Set("items", std::move(items));
  result.Set("canAdd", profiles::IsMultipleProfilesEnabled() &&
                           profiles::IsProfileCreationAllowed());
  return result;
}

ProfileAttributesEntry* KiteProfilesHandler::Find(const base::ListValue& args) {
  if (args.size() != 2 || !args[1].is_string()) {
    return nullptr;
  }
  for (ProfileAttributesEntry* entry : Storage().GetAllProfilesAttributes()) {
    if (IdOf(entry->GetPath()) == args[1].GetString() && !entry->IsOmitted()) {
      return entry;
    }
  }
  return nullptr;
}

void KiteProfilesHandler::HandleGet(const base::ListValue& args) {
  if (args.size() != 1 || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteProfilesHandler::HandleCreate(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  std::u16string name;
  if (args.size() == 3 && args[1].is_string() && args[2].is_int()) {
    base::TrimWhitespace(base::UTF8ToUTF16(args[1].GetString()),
                         base::TRIM_ALL, &name);
  }
  if (name.empty() || name.size() > kLongestName ||
      !profiles::IsMultipleProfilesEnabled() ||
      !profiles::IsProfileCreationAllowed()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  ProfileManager::CreateMultiProfileAsync(
      name, profiles::GetPlaceholderAvatarIndex(), /*is_hidden=*/false,
      base::BindOnce(&OpenNew, static_cast<SkColor>(args[2].GetInt()),
                     base::BindOnce(&KiteProfilesHandler::OnCreated,
                                    weak_factory_.GetWeakPtr(),
                                    args[0].GetString())));
}

void KiteProfilesHandler::OnCreated(const std::string& callback, bool created) {
  if (created) {
    ResolveJavascriptCallback(base::Value(callback), Snapshot());
  } else {
    RejectJavascriptCallback(base::Value(callback), base::Value("failed"));
  }
}

void KiteProfilesHandler::HandleOpen(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  const ProfileAttributesEntry* entry = Find(args);
  if (!entry) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  profiles::SwitchToProfile(entry->GetPath(), /*always_create=*/false);
  ResolveJavascriptCallback(args[0], base::Value(true));
}

void KiteProfilesHandler::HandleRemove(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  const ProfileAttributesEntry* entry = Find(args);
  if (!entry || entry->GetPath() == current()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  webui::DeleteProfileAtPath(entry->GetPath(),
                             ProfileMetrics::DELETE_PROFILE_SETTINGS);
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteProfilesHandler::Tell() {
  FireWebUIListener("kite-profiles-changed", Snapshot());
}

void KiteProfilesHandler::OnProfileAdded(const base::FilePath& path) {
  Tell();
}

void KiteProfilesHandler::OnProfileWasRemoved(const base::FilePath& path,
                                              const std::u16string& name) {
  Tell();
}

void KiteProfilesHandler::OnProfileNameChanged(const base::FilePath& path,
                                               const std::u16string& old_name) {
  Tell();
}

void KiteProfilesHandler::OnProfileThemeColorsChanged(
    const base::FilePath& path) {
  Tell();
}
