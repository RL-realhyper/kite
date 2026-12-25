#include "chrome/browser/ui/webui/kite/kite_workspaces_handler.h"

#include <algorithm>
#include <utility>
#include <vector>

#include "base/functional/bind.h"
#include "base/location.h"
#include "base/memory/weak_ptr.h"
#include "base/no_destructor.h"
#include "base/strings/string_util.h"
#include "base/strings/utf_string_conversions.h"
#include "base/task/single_thread_task_runner.h"
#include "base/uuid.h"
#include "build/build_config.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "components/prefs/pref_service.h"
#include "components/prefs/scoped_user_pref_update.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_ui.h"
#include "url/gurl.h"

#if BUILDFLAG(IS_ANDROID)
#include "chrome/browser/android/tab_android.h"
#include "chrome/browser/tab_list/tab_list_interface.h"
#include "chrome/browser/ui/android/tab_model/tab_model.h"
#include "chrome/browser/ui/android/tab_model/tab_model_list.h"
#include "components/tabs/public/tab_interface.h"
#else
#include "chrome/browser/ui/browser_tabstrip.h"
#include "chrome/browser/ui/tabs/tab_enums.h"
#include "chrome/browser/ui/tabs/tab_strip_model.h"
#include "chrome/browser/ui/webui/webui_embedding_context.h"
#endif

namespace {

constexpr size_t kMaxWorkspaces = 20;
constexpr size_t kMaxTabs = 200;
constexpr size_t kMaxNameLength = 60;
constexpr size_t kMaxTokenLength = 20;
constexpr char kFirstWorkspaceId[] = "main";

struct Claim {
  base::WeakPtr<BrowserWindowInterface> window;
  std::string workspace;
};

std::vector<Claim>& Claims() {
  static base::NoDestructor<std::vector<Claim>> claims;
  std::erase_if(*claims, [](const Claim& claim) { return !claim.window; });
  return *claims;
}

bool IsOpenElsewhere(const std::string& workspace,
                     BrowserWindowInterface* window) {
  return std::ranges::any_of(Claims(), [&](const Claim& claim) {
    return claim.workspace == workspace && claim.window.get() != window &&
           claim.window->GetProfile() == window->GetProfile();
  });
}

void SetClaim(BrowserWindowInterface* window, const std::string& workspace) {
  std::vector<Claim>& claims = Claims();
  std::erase_if(claims, [window](const Claim& claim) {
    return claim.window.get() == window;
  });
  claims.push_back({window->GetWeakPtr(), workspace});
}

base::DictValue MakeWorkspace(const std::string& id,
                              const std::string& name,
                              const std::string& color,
                              const std::string& icon) {
  base::DictValue item;
  item.Set("id", id);
  item.Set("name", name);
  item.Set("color", color);
  item.Set("icon", icon);
  item.Set("tabs", base::ListValue());
  return item;
}

base::ListValue& ItemsOf(base::DictValue& store) {
  base::ListValue& items = *store.EnsureList("items");
  if (items.empty()) {
    items.Append(MakeWorkspace(kFirstWorkspaceId, "Personal", "sky", "home"));
    store.Set("current", kFirstWorkspaceId);
  }
  return items;
}

base::DictValue* FindWorkspace(base::ListValue& items, const std::string& id) {
  for (base::Value& item : items) {
    if (!item.is_dict()) {
      continue;
    }
    const std::string* item_id = item.GetDict().FindString("id");
    if (item_id && *item_id == id) {
      return &item.GetDict();
    }
  }
  return nullptr;
}

std::string CurrentWorkspace(BrowserWindowInterface* window,
                             const base::DictValue& store) {
  for (const Claim& claim : Claims()) {
    if (claim.window.get() == window) {
      return claim.workspace;
    }
  }
  const std::string* saved = store.FindString("current");
  if (!saved || IsOpenElsewhere(*saved, window)) {
    return std::string();
  }
  SetClaim(window, *saved);
  return *saved;
}

bool IsWorthSaving(const GURL& url) {
  return url.SchemeIsHTTPOrHTTPS() || url.SchemeIsFile() ||
         url.SchemeIs("chrome-extension");
}

GURL SavedAddress(const base::Value& tab) {
  const std::string* spec =
      tab.is_dict() ? tab.GetDict().FindString("url") : nullptr;
  const GURL url(spec ? *spec : std::string());
  return url.is_valid() && IsWorthSaving(url) ? url : GURL();
}

void SaveTab(base::ListValue& saved, const GURL& url, bool pinned) {
  if (!IsWorthSaving(url) || saved.size() >= kMaxTabs) {
    return;
  }
  base::DictValue tab;
  tab.Set("url", url.spec());
  tab.Set("pinned", pinned);
  saved.Append(std::move(tab));
}

#if BUILDFLAG(IS_ANDROID)
BrowserWindowInterface* WindowShowing(content::WebContents* contents) {
  tabs::TabInterface* tab = tabs::TabInterface::MaybeGetFromContents(contents);
  if (tab) {
    return tab->GetBrowserWindowInterface();
  }
  BrowserWindowInterface* window = nullptr;
  TabModelList::ForEachAll([&window](TabModel* model) {
    for (int i = 0; !model->IsOffTheRecord() && i < model->GetTabCount(); ++i) {
      TabAndroid* open = model->GetTabAt(i);
      if (open && open->GetBrowserWindowInterface()) {
        window = open->GetBrowserWindowInterface();
        return false;
      }
    }
    return true;
  });
  return window;
}

base::ListValue OpenTabs(BrowserWindowInterface* window) {
  base::ListValue saved;
  TabListInterface* list = TabListInterface::From(window);
  if (!list) {
    return saved;
  }
  for (tabs::TabInterface* open : list->GetAllTabs()) {
    const TabAndroid* tab = TabAndroid::FromTabHandle(open->GetHandle());
    if (tab) {
      SaveTab(saved, tab->GetURL(), tab->IsPinned());
    }
  }
  return saved;
}

void ReplaceTabs(base::WeakPtr<BrowserWindowInterface> window,
                 base::ListValue saved) {
  TabListInterface* list =
      window ? TabListInterface::From(window.get()) : nullptr;
  if (!list) {
    return;
  }
  std::vector<tabs::TabHandle> previous;
  for (tabs::TabInterface* open : list->GetAllTabs()) {
    previous.push_back(open->GetHandle());
  }
  bool opened = false;
  for (const base::Value& tab : saved) {
    const GURL url = SavedAddress(tab);
    if (url.is_empty()) {
      continue;
    }
    tabs::TabInterface* added =
        list->OpenTab(url, list->GetTabCount(), !opened);
    if (!added) {
      continue;
    }
    opened = true;
    if (tab.GetDict().FindBool("pinned").value_or(false)) {
      list->PinTab(added->GetHandle());
    }
  }
  if (!opened && !list->OpenTab(GURL(), list->GetTabCount(), true)) {
    return;
  }
  for (const tabs::TabHandle& tab : previous) {
    list->CloseTab(tab);
  }
}
#else
BrowserWindowInterface* WindowShowing(content::WebContents* contents) {
  return webui::GetBrowserWindowInterface(contents);
}

base::ListValue OpenTabs(BrowserWindowInterface* window) {
  base::ListValue saved;
  TabStripModel* strip = window->GetTabStripModel();
  for (int i = 0; i < strip->count(); ++i) {
    SaveTab(saved, strip->GetWebContentsAt(i)->GetVisibleURL(),
            strip->IsTabPinned(i));
  }
  return saved;
}

void ReplaceTabs(base::WeakPtr<BrowserWindowInterface> window,
                 base::ListValue saved) {
  if (!window) {
    return;
  }
  TabStripModel* strip = window->GetTabStripModel();
  std::vector<base::WeakPtr<content::WebContents>> previous;
  for (int i = 0; i < strip->count(); ++i) {
    previous.push_back(strip->GetWebContentsAt(i)->GetWeakPtr());
  }
  bool opened = false;
  for (const base::Value& tab : saved) {
    const GURL url = SavedAddress(tab);
    if (url.is_empty()) {
      continue;
    }
    chrome::AddTabAt(window.get(), url, -1, !opened, std::nullopt,
                     tab.GetDict().FindBool("pinned").value_or(false));
    opened = true;
  }
  if (!opened) {
    chrome::AddTabAt(window.get(), GURL(), -1, true);
  }
  for (const base::WeakPtr<content::WebContents>& contents : previous) {
    if (!window || !contents) {
      continue;
    }
    const int index = strip->GetIndexOfWebContents(contents.get());
    if (index != TabStripModel::kNoTab) {
      strip->CloseWebContentsAt(index, TabCloseTypes::CLOSE_USER_GESTURE);
    }
  }
}
#endif

bool IsToken(const std::string& value) {
  return !value.empty() && value.size() <= kMaxTokenLength &&
         std::ranges::all_of(value, [](char c) {
           return base::IsAsciiLower(c) || base::IsAsciiDigit(c) || c == '-';
         });
}

}  // namespace

namespace kite {

WorkspaceLook::WorkspaceLook()
    : name(u"Personal"), color("sky"), icon("home") {}
WorkspaceLook::WorkspaceLook(const WorkspaceLook&) = default;
WorkspaceLook::~WorkspaceLook() = default;

WorkspaceLook LookOfWorkspace(BrowserWindowInterface* window) {
  WorkspaceLook look;
  const base::DictValue& store =
      window->GetProfile()->GetPrefs()->GetDict(kKiteWorkspacesPrefName);
  const base::ListValue* items = store.FindList("items");
  if (!items || items->empty()) {
    return look;
  }
  const std::string current = CurrentWorkspace(window, store);
  for (const base::Value& item : *items) {
    const base::DictValue* found = item.GetIfDict();
    const std::string* id = found ? found->FindString("id") : nullptr;
    if (!id || *id != current) {
      continue;
    }
    const std::string* name = found->FindString("name");
    const std::string* color = found->FindString("color");
    const std::string* icon = found->FindString("icon");
    look.name = name && !name->empty() ? base::UTF8ToUTF16(*name) : u"Unnamed";
    look.color = color ? *color : look.color;
    look.icon = icon ? *icon : look.icon;
    return look;
  }
  look.name = u"Workspaces";
  return look;
}

}  // namespace kite

KiteWorkspacesHandler::KiteWorkspacesHandler() = default;

KiteWorkspacesHandler::~KiteWorkspacesHandler() = default;

Profile* KiteWorkspacesHandler::profile() {
  return Profile::FromWebUI(web_ui());
}

BrowserWindowInterface* KiteWorkspacesHandler::window() {
  BrowserWindowInterface* window =
      WindowShowing(web_ui()->GetWebContents());
  return window && window->GetType() == BrowserWindowInterface::TYPE_NORMAL &&
                 !profile()->IsOffTheRecord()
             ? window
             : nullptr;
}

void KiteWorkspacesHandler::RegisterMessages() {
  web_ui()->RegisterMessageCallback(
      "kiteGetWorkspaces",
      base::BindRepeating(&KiteWorkspacesHandler::HandleGet,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSaveWorkspace",
      base::BindRepeating(&KiteWorkspacesHandler::HandleSave,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteRemoveWorkspace",
      base::BindRepeating(&KiteWorkspacesHandler::HandleRemove,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSwitchWorkspace",
      base::BindRepeating(&KiteWorkspacesHandler::HandleSwitch,
                          base::Unretained(this)));
}

base::DictValue KiteWorkspacesHandler::Snapshot() {
  base::DictValue result;
  BrowserWindowInterface* browser = window();
  result.Set("available", browser != nullptr);
  base::ListValue list;
  if (browser) {
    ScopedDictPrefUpdate store(profile()->GetPrefs(), kKiteWorkspacesPrefName);
    base::ListValue& items = ItemsOf(*store);
    const std::string current = CurrentWorkspace(browser, *store);
    result.Set("current", current);
    for (const base::Value& item : items) {
      if (!item.is_dict()) {
        continue;
      }
      const base::DictValue& source = item.GetDict();
      const std::string* id = source.FindString("id");
      if (!id) {
        continue;
      }
      base::DictValue entry;
      entry.Set("id", *id);
      for (const char* key : {"name", "color", "icon"}) {
        const std::string* text = source.FindString(key);
        entry.Set(key, text ? *text : std::string());
      }
      const base::ListValue* tabs = source.FindList("tabs");
      const size_t count = *id == current
                               ? OpenTabs(browser).size()
                           : tabs ? tabs->size()
                                  : 0;
      entry.Set("count", static_cast<int>(count));
      entry.Set("elsewhere", IsOpenElsewhere(*id, browser));
      list.Append(std::move(entry));
    }
  }
  result.Set("items", std::move(list));
  return result;
}

void KiteWorkspacesHandler::HandleGet(const base::ListValue& args) {
  if (args.size() != 1 || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteWorkspacesHandler::HandleSave(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  const base::DictValue* change =
      args.size() == 2 ? args[1].GetIfDict() : nullptr;
  const std::string* id = change ? change->FindString("id") : nullptr;
  const std::string* name = change ? change->FindString("name") : nullptr;
  const std::string* color = change ? change->FindString("color") : nullptr;
  const std::string* icon = change ? change->FindString("icon") : nullptr;
  if (!window() || !id || !name || !color || !icon || !IsToken(*color) ||
      !IsToken(*icon) || name->size() > kMaxNameLength) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  {
    ScopedDictPrefUpdate store(profile()->GetPrefs(), kKiteWorkspacesPrefName);
    base::ListValue& items = ItemsOf(*store);
    if (base::DictValue* found = FindWorkspace(items, *id)) {
      found->Set("name", *name);
      found->Set("color", *color);
      found->Set("icon", *icon);
    } else if (id->empty() && items.size() < kMaxWorkspaces) {
      items.Append(
          MakeWorkspace(base::Uuid::GenerateRandomV4().AsLowercaseString(),
                        *name, *color, *icon));
    } else {
      RejectJavascriptCallback(args[0], base::Value("refused"));
      return;
    }
  }
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteWorkspacesHandler::HandleRemove(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  BrowserWindowInterface* browser = window();
  if (!browser || args.size() != 2 || !args[1].is_string()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  const std::string& id = args[1].GetString();
  {
    ScopedDictPrefUpdate store(profile()->GetPrefs(), kKiteWorkspacesPrefName);
    base::ListValue& items = ItemsOf(*store);
    if (items.size() < 2 || id == CurrentWorkspace(browser, *store) ||
        IsOpenElsewhere(id, browser)) {
      RejectJavascriptCallback(args[0], base::Value("in use"));
      return;
    }
    items.EraseIf([&id](const base::Value& item) {
      const std::string* item_id =
          item.is_dict() ? item.GetDict().FindString("id") : nullptr;
      return item_id && *item_id == id;
    });
  }
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteWorkspacesHandler::HandleSwitch(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  BrowserWindowInterface* browser = window();
  if (!browser || args.size() != 2 || !args[1].is_string()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  const std::string& id = args[1].GetString();
  base::ListValue next;
  {
    ScopedDictPrefUpdate store(profile()->GetPrefs(), kKiteWorkspacesPrefName);
    base::ListValue& items = ItemsOf(*store);
    const std::string current = CurrentWorkspace(browser, *store);
    if (id == current || !FindWorkspace(items, id) ||
        IsOpenElsewhere(id, browser)) {
      RejectJavascriptCallback(args[0], base::Value("in use"));
      return;
    }
    base::ListValue open = OpenTabs(browser);
    if (!open.empty()) {
      base::DictValue* leaving = FindWorkspace(items, current);
      if (!leaving && items.size() < kMaxWorkspaces) {
        items.Append(
            MakeWorkspace(base::Uuid::GenerateRandomV4().AsLowercaseString(),
                          "Saved window", "slate", "browser"));
        leaving = &items.back().GetDict();
      }
      if (!leaving) {
        RejectJavascriptCallback(args[0], base::Value("too many"));
        return;
      }
      leaving->Set("tabs", std::move(open));
    }
    if (const base::ListValue* tabs =
            FindWorkspace(items, id)->FindList("tabs")) {
      next = tabs->Clone();
    }
    store->Set("current", id);
    SetClaim(browser, id);
  }
  ResolveJavascriptCallback(args[0], base::Value(true));
  base::SingleThreadTaskRunner::GetCurrentDefault()->PostTask(
      FROM_HERE,
      base::BindOnce(&ReplaceTabs, browser->GetWeakPtr(), std::move(next)));
}
