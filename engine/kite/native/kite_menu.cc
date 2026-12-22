#include "chrome/browser/kite/kite_menu.h"

#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "base/files/file_path.h"
#include "base/functional/bind.h"
#include "base/functional/callback.h"
#include "base/memory/weak_ptr.h"
#include "base/values.h"
#include "chrome/app/chrome_command_ids.h"
#include "chrome/app/vector_icons/vector_icons.h"
#include "chrome/browser/browser_process.h"
#include "chrome/browser/kite/containers.h"
#include "chrome/browser/kite/kite_menu_rows.h"
#include "chrome/browser/kite/kite_panel.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/profiles/profile_attributes_entry.h"
#include "chrome/browser/profiles/profile_attributes_storage.h"
#include "chrome/browser/profiles/profile_manager.h"
#include "chrome/browser/profiles/profile_window.h"
#include "chrome/browser/profiles/profiles_state.h"
#include "chrome/browser/search_engines/template_url_service_factory.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/profiles/profile_colors_util.h"
#include "chrome/browser/ui/singleton_tabs.h"
#include "components/prefs/pref_service.h"
#include "components/search_engines/template_url.h"
#include "components/search_engines/template_url_service.h"
#include "ui/base/models/image_model.h"
#include "ui/color/color_id.h"
#include "ui/gfx/vector_icon_types.h"
#include "ui/menus/simple_menu_model.h"
#include "url/gurl.h"

namespace kite {

namespace {

constexpr int kFirstAction = 40960;
constexpr int kContainersMenu = 40955;
constexpr int kMostContainers = 32;
constexpr int kProfilesMenu = 40958;
constexpr int kFirstProfile = 40910;
constexpr size_t kMostProfiles = 32;
constexpr char kWebsite[] = "https://getkite.pages.dev/";
constexpr char kHelpPage[] = "https://github.com/RL-realhyper/kite/issues";
constexpr char kAboutPage[] = "chrome://kite/settings#about";
constexpr int kWebsiteItem = 40996;
constexpr int kReportItem = 40997;
constexpr int kNewProfileItem = 40998;
constexpr int kProfileSettingsItem = 40999;
constexpr char kNewProfilePage[] = "chrome://kite/settings#profiles/new";
constexpr char kProfilesPage[] = "chrome://kite/settings#profiles";

ui::ImageModel IconOf(const gfx::VectorIcon& icon) {
  return ui::ImageModel::FromVectorIcon(icon, ui::kColorMenuIcon,
                                        ui::SimpleMenuModel::kDefaultIconSize);
}

GURL SearchStartPage(Profile* profile) {
  TemplateURLService* engines =
      TemplateURLServiceFactory::GetForProfile(profile);
  const TemplateURL* chosen =
      engines ? engines->GetDefaultSearchProvider() : nullptr;
  return chosen ? chosen->GenerateSearchURL(engines->search_terms_data())
                      .GetWithEmptyPath()
                : GURL();
}

class ActionMenu : public ui::SimpleMenuModel,
                   public ui::SimpleMenuModel::Delegate {
 public:
  explicit ActionMenu(BrowserWindowInterface* browser)
      : ui::SimpleMenuModel(this), browser_(browser->GetWeakPtr()) {}

  void ExecuteCommand(int command_id, int event_flags) override {
    if (browser_) {
      Run(browser_.get(), command_id);
    }
  }

 protected:
  virtual void Run(BrowserWindowInterface* browser, int command_id) = 0;

  BrowserWindowInterface* browser() const { return browser_.get(); }

 private:
  const base::WeakPtr<BrowserWindowInterface> browser_;
};

class ContainersMenu : public ActionMenu {
 public:
  explicit ContainersMenu(BrowserWindowInterface* browser)
      : ActionMenu(browser) {
    for (const base::Value& item :
         browser->GetProfile()->GetPrefs()->GetList(kContainersPrefName)) {
      const std::string* id =
          item.is_dict() ? item.GetDict().FindString("id") : nullptr;
      if (!id || !IsContainerId(*id) || ids_.size() == kMostContainers) {
        continue;
      }
      AddItemWithIcon(
          kFirstAction + static_cast<int>(ids_.size()),
          ContainerName(browser->GetProfile(), *id),
          ui::ImageModel::FromVectorIcon(
              kKiteContainersIcon, ContainerColor(browser->GetProfile(), *id),
              kDefaultIconSize));
      ids_.push_back(*id);
    }
  }

 private:
  void Run(BrowserWindowInterface* browser, int command_id) override {
    const size_t index = static_cast<size_t>(command_id - kFirstAction);
    if (index < ids_.size()) {
      OpenInContainer(browser, ids_[index],
                      SearchStartPage(browser->GetProfile()));
    }
  }

  std::vector<std::string> ids_;
};

class ProfilesMenu : public ActionMenu {
 public:
  explicit ProfilesMenu(BrowserWindowInterface* browser) : ActionMenu(browser) {
    const base::FilePath here = browser->GetProfile()->GetPath();
    for (const ProfileAttributesEntry* entry :
         g_browser_process->profile_manager()
             ->GetProfileAttributesStorage()
             .GetAllProfilesAttributesSortedByLocalProfileNameWithCheck()) {
      if (entry->IsOmitted() || paths_.size() == kMostProfiles) {
        continue;
      }
      const std::optional<ProfileThemeColors> colors =
          entry->GetProfileThemeColorsIfSet();
      const int command_id = kFirstProfile + static_cast<int>(paths_.size());
      AddItemWithIcon(
          command_id, entry->GetLocalProfileName(),
          colors ? ui::ImageModel::FromVectorIcon(kKiteProfileIcon,
                                                  colors->profile_color_seed,
                                                  kDefaultIconSize)
                 : IconOf(kKiteProfileIcon));
      if (entry->GetPath() == here) {
        SetMinorText(GetItemCount() - 1, u"This window");
      }
      paths_.push_back(entry->GetPath());
    }
    AddSeparator(ui::NORMAL_SEPARATOR);
    if (profiles::IsProfileCreationAllowed()) {
      AddItemWithIcon(kNewProfileItem, u"New profile",
                      IconOf(kKitePlusIcon));
    }
    AddItemWithIcon(kProfileSettingsItem, u"Manage profiles",
                    IconOf(kKiteSettingsIcon));
  }

 private:
  void Run(BrowserWindowInterface* browser, int command_id) override {
    if (command_id == kNewProfileItem || command_id == kProfileSettingsItem) {
      ShowSingletonTab(browser, GURL(command_id == kNewProfileItem
                                         ? kNewProfilePage
                                         : kProfilesPage));
      return;
    }
    const size_t index = static_cast<size_t>(command_id - kFirstProfile);
    if (index < paths_.size()) {
      profiles::SwitchToProfile(paths_[index], /*always_create=*/false);
    }
  }

  std::vector<base::FilePath> paths_;
};

class HelpMenu : public ActionMenu {
 public:
  explicit HelpMenu(BrowserWindowInterface* browser) : ActionMenu(browser) {
    AddItemWithIcon(IDC_ABOUT, u"About Kite", IconOf(kKiteInfoIcon));
    AddItemWithIcon(kWebsiteItem, u"Kite's website", IconOf(kKiteWindowIcon));
    AddItemWithIcon(kReportItem, u"Report a problem", IconOf(kKiteNoteIcon));
  }

 private:
  void Run(BrowserWindowInterface* browser, int command_id) override {
    ShowSingletonTab(browser, GURL(command_id == IDC_ABOUT      ? kAboutPage
                                   : command_id == kWebsiteItem ? kWebsite
                                                                : kHelpPage));
  }
};

struct Look {
  int command;
  const gfx::VectorIcon* icon;
  const char16_t* label;
};

}  // namespace

bool IsMenuCommand(int command_id) {
  return command_id == kContainersMenu || command_id == kProfilesMenu ||
         command_id == kSidebarRow || IsPanelCommand(command_id);
}

void AddSpaceItems(ui::SimpleMenuModel* menu,
                   Submenus& submenus,
                   BrowserWindowInterface* browser) {
  if (!browser->GetProfile()->IsRegularProfile()) {
    return;
  }
  submenus.push_back(std::make_unique<ContainersMenu>(browser));
  menu->AddSubMenuWithIcon(kContainersMenu, u"New container tab",
                           submenus.back().get(), IconOf(kKiteContainersIcon));
  menu->AddItemWithIcon(IDC_KITE_WORKSPACES, u"Workspaces",
                        IconOf(kKiteWorkspacesIcon));
  submenus.push_back(std::make_unique<ProfilesMenu>(browser));
  menu->AddSubMenuWithIcon(kProfilesMenu, u"Profiles", submenus.back().get(),
                           IconOf(kKiteProfileIcon));
}

void AddViewItems(ui::SimpleMenuModel* menu) {
  menu->AddItemWithIcon(IDC_KITE_VPN, u"VPN", IconOf(kKiteVpnIcon));
  menu->AddSeparator(ui::NORMAL_SEPARATOR);
  menu->AddItemWithIcon(kSidebarRow, u"Sidebar", IconOf(kKiteSidebarIcon));
}

void AddToolItems(ui::SimpleMenuModel* menu) {
  menu->AddItemWithIcon(IDC_KITE_SCRATCHPAD, u"Scratchpad",
                        IconOf(kKiteNoteIcon));
  menu->AddItemWithIcon(IDC_KITE_SHIELD, u"Shield and site identity",
                        IconOf(kKiteShieldIcon));
  menu->AddItemWithIcon(IDC_KITE_SYNC, u"Sync", IconOf(kKiteSyncIcon));
}

void AddHelpItems(ui::SimpleMenuModel* menu,
                  Submenus& submenus,
                  BrowserWindowInterface* browser) {
  submenus.push_back(std::make_unique<HelpMenu>(browser));
  menu->AddSubMenuWithIcon(IDC_HELP_MENU, u"Help", submenus.back().get(),
                           IconOf(kKiteInfoIcon));
}

void DressMenu(ui::SimpleMenuModel* menu) {
  for (const Look& look : {
           Look{IDC_NEW_TAB, &kKiteNewTabIcon, nullptr},
           Look{IDC_NEW_WINDOW, &kKiteWindowIcon, nullptr},
           Look{IDC_NEW_INCOGNITO_WINDOW, &kKitePrivateIcon,
                u"New private window"},
           Look{IDC_PASSWORDS_AND_AUTOFILL_MENU, &kKiteKeyIcon, nullptr},
           Look{IDC_RECENT_TABS_MENU, &kKiteHistoryIcon, nullptr},
           Look{IDC_BOOKMARKS_MENU, &kKiteBookmarksIcon, nullptr},
           Look{IDC_SHOW_DOWNLOADS, &kKiteDownloadsIcon, nullptr},
           Look{IDC_EXTENSIONS_SUBMENU, &kKiteExtensionsIcon, nullptr},
           Look{IDC_FIND_EXTENSIONS, &kKiteExtensionsIcon, nullptr},
           Look{IDC_CLEAR_BROWSING_DATA, &kKiteTrashIcon, nullptr},
           Look{IDC_PRINT, &kKitePrinterIcon, nullptr},
           Look{IDC_FIND_AND_EDIT_MENU, &kKiteFindIcon, nullptr},
           Look{IDC_SAVE_AND_SHARE_MENU, &kKiteFileIcon, u"Save and share"},
           Look{IDC_MORE_TOOLS_MENU, &kKiteToolsIcon, nullptr},
           Look{IDC_OPTIONS, &kKiteSettingsIcon, nullptr},
           Look{IDC_EXIT, &kKiteExitIcon, nullptr},
       }) {
    const std::optional<size_t> index = menu->GetIndexOfCommandId(look.command);
    if (!index) {
      continue;
    }
    menu->SetIcon(*index, IconOf(*look.icon));
    if (look.label) {
      menu->SetLabel(*index, look.label);
    }
  }
  for (int command : {IDC_SAVED_TAB_GROUPS_MENU, IDC_SHOW_TRANSLATE}) {
    if (const std::optional<size_t> index = menu->GetIndexOfCommandId(command)) {
      menu->SetVisibleAt(*index, false);
    }
  }
}

}  // namespace kite
