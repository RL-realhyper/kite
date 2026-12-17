#include "chrome/browser/ui/webui/kite/kite_containers_handler.h"

#include <algorithm>
#include <string>
#include <utility>
#include <vector>

#include "base/functional/bind.h"
#include "base/strings/string_util.h"
#include "base/uuid.h"
#include "chrome/browser/kite/containers.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/tabs/tab_enums.h"
#include "chrome/browser/ui/tabs/tab_strip_model.h"
#include "chrome/browser/ui/webui/webui_embedding_context.h"
#include "components/prefs/pref_service.h"
#include "components/prefs/scoped_user_pref_update.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_ui.h"
#include "url/gurl.h"

namespace {

constexpr size_t kMaxContainers = 20;
constexpr size_t kMaxNameLength = 40;
constexpr size_t kMaxColorLength = 16;

bool IsColor(const std::string& color) {
  return !color.empty() && color.size() <= kMaxColorLength &&
         std::ranges::all_of(color,
                             [](char c) { return base::IsAsciiLower(c); });
}

base::DictValue* Find(base::ListValue& list, const std::string& id) {
  for (base::Value& item : list) {
    const std::string* found =
        item.is_dict() ? item.GetDict().FindString("id") : nullptr;
    if (found && *found == id) {
      return &item.GetDict();
    }
  }
  return nullptr;
}

}  // namespace

KiteContainersHandler::KiteContainersHandler() = default;

KiteContainersHandler::~KiteContainersHandler() = default;

Profile* KiteContainersHandler::profile() {
  return Profile::FromWebUI(web_ui());
}

BrowserWindowInterface* KiteContainersHandler::window() {
  BrowserWindowInterface* window =
      webui::GetBrowserWindowInterface(web_ui()->GetWebContents());
  return window && window->GetType() == BrowserWindowInterface::TYPE_NORMAL &&
                 !profile()->IsOffTheRecord()
             ? window
             : nullptr;
}

void KiteContainersHandler::RegisterMessages() {
  web_ui()->RegisterMessageCallback(
      "kiteGetContainers",
      base::BindRepeating(&KiteContainersHandler::HandleGet,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSaveContainer",
      base::BindRepeating(&KiteContainersHandler::HandleSave,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteRemoveContainer",
      base::BindRepeating(&KiteContainersHandler::HandleRemove,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteOpenContainer",
      base::BindRepeating(&KiteContainersHandler::HandleOpen,
                          base::Unretained(this)));
}

base::DictValue KiteContainersHandler::Snapshot() {
  base::DictValue result;
  BrowserWindowInterface* browser = window();
  content::WebContents* page =
      browser ? browser->GetTabStripModel()->GetActiveWebContents() : nullptr;
  const GURL address = page ? page->GetLastCommittedURL() : GURL();
  result.Set("available", browser != nullptr);
  result.Set("current", kite::ContainerOf(page));
  result.Set("site",
             address.SchemeIsHTTPOrHTTPS() ? address.GetHost() : std::string());
  result.Set(
      "items",
      profile()->GetPrefs()->GetList(kite::kContainersPrefName).Clone());
  return result;
}

void KiteContainersHandler::HandleGet(const base::ListValue& args) {
  if (args.size() != 1 || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteContainersHandler::HandleSave(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  if (args.size() != 4 || !args[1].is_string() || !args[2].is_string() ||
      !args[3].is_string() || !window() || args[2].GetString().empty() ||
      args[2].GetString().size() > kMaxNameLength ||
      !IsColor(args[3].GetString())) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  {
    ScopedListPrefUpdate list(profile()->GetPrefs(),
                              kite::kContainersPrefName);
    base::DictValue* container = Find(*list, args[1].GetString());
    if (!container && args[1].GetString().empty() &&
        list->size() < kMaxContainers) {
      std::string id = base::Uuid::GenerateRandomV4().AsLowercaseString();
      std::erase(id, '-');
      base::DictValue created;
      created.Set("id", id.substr(0, 16));
      list->Append(std::move(created));
      container = &list->back().GetDict();
    }
    if (!container) {
      RejectJavascriptCallback(args[0], base::Value("refused"));
      return;
    }
    container->Set("name", args[2].GetString());
    container->Set("color", args[3].GetString());
  }
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteContainersHandler::HandleRemove(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  BrowserWindowInterface* browser = window();
  if (!browser || args.size() != 2 || !args[1].is_string() ||
      !kite::IsContainerId(args[1].GetString())) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  const std::string id = args[1].GetString();
  TabStripModel* strip = browser->GetTabStripModel();
  for (int i = strip->count() - 1; i >= 0; --i) {
    if (strip->count() > 1 &&
        kite::ContainerOf(strip->GetWebContentsAt(i)) == id) {
      strip->CloseWebContentsAt(i, TabCloseTypes::CLOSE_NONE);
    }
  }
  {
    ScopedListPrefUpdate list(profile()->GetPrefs(),
                              kite::kContainersPrefName);
    list->EraseIf([&id](const base::Value& item) {
      const std::string* found =
          item.is_dict() ? item.GetDict().FindString("id") : nullptr;
      return found && *found == id;
    });
  }
  kite::ForgetContainer(profile(), id);
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteContainersHandler::HandleOpen(const base::ListValue& args) {
  BrowserWindowInterface* browser = window();
  if (!browser || args.size() != 2 || !args[0].is_string() ||
      !args[1].is_string()) {
    return;
  }
  GURL address(args[1].GetString());
  if (args[1].GetString().empty()) {
    content::WebContents* page =
        browser->GetTabStripModel()->GetActiveWebContents();
    address = page ? page->GetLastCommittedURL() : GURL();
  }
  kite::OpenInContainer(browser, args[0].GetString(), address);
}
