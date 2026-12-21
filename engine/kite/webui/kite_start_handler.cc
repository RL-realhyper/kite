#include "chrome/browser/ui/webui/kite/kite_start_handler.h"

#include <stdint.h>

#include <utility>

#include "base/functional/bind.h"
#include "base/location.h"
#include "base/memory/scoped_refptr.h"
#include "base/strings/string_util.h"
#include "base/strings/utf_string_conversions.h"
#include "base/uuid.h"
#include "chrome/browser/bookmarks/bookmark_model_factory.h"
#include "chrome/browser/browser_process.h"
#include "chrome/browser/importer/external_process_importer_host.h"
#include "chrome/browser/importer/importer_list.h"
#include "chrome/browser/importer/profile_writer.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/profiles/profile_attributes_entry.h"
#include "chrome/browser/profiles/profile_attributes_storage.h"
#include "chrome/browser/profiles/profile_manager.h"
#include "chrome/browser/profiles/profiles_state.h"
#include "components/bookmarks/browser/bookmark_model.h"
#include "components/bookmarks/browser/bookmark_node.h"
#include "components/bookmarks/browser/url_and_title.h"
#include "components/bookmarks/common/bookmark_metrics.h"
#include "components/user_data_importer/common/importer_data_types.h"
#include "content/public/browser/web_ui.h"
#include "url/gurl.h"

namespace {

constexpr size_t kLongestName = 80;
constexpr int kDeepest = 32;
constexpr int kMostBookmarks = 100000;

constexpr std::pair<user_data_importer::ImportItem, const char*> kItems[] = {
    {user_data_importer::FAVORITES, "bookmarks"},
    {user_data_importer::HISTORY, "history"},
    {user_data_importer::SEARCH_ENGINES, "searchEngines"},
    {user_data_importer::PASSWORDS, "passwords"},
};

uint16_t ItemsIn(const base::ListValue& names) {
  uint16_t items = user_data_importer::NONE;
  for (const base::Value& name : names) {
    if (!name.is_string()) {
      continue;
    }
    for (const auto& [item, known] : kItems) {
      if (name.GetString() == known) {
        items |= item;
      }
    }
  }
  return items;
}

base::ListValue NamesOf(uint16_t items) {
  base::ListValue names;
  for (const auto& [item, name] : kItems) {
    if (items & item) {
      names.Append(name);
    }
  }
  return names;
}

bool MayImport(const GURL& address) {
  return address.is_valid() &&
         (address.SchemeIsHTTPOrHTTPS() || address.SchemeIsFile() ||
          address.SchemeIs("ftp") || address.SchemeIs("javascript"));
}

struct Added {
  int bookmarks = 0;
  int folders = 0;
  int skipped = 0;
};

void AddNodes(bookmarks::BookmarkModel* model,
              const bookmarks::BookmarkNode* parent,
              const base::ListValue& nodes,
              int depth,
              Added& added) {
  if (depth > kDeepest) {
    return;
  }
  for (const base::Value& value : nodes) {
    const base::DictValue* node = value.GetIfDict();
    if (!node || added.bookmarks >= kMostBookmarks) {
      continue;
    }
    const std::string* title = node->FindString("title");
    const std::u16string label = title ? base::UTF8ToUTF16(*title) : u"";
    if (const base::ListValue* children = node->FindList("children")) {
      const bookmarks::BookmarkNode* folder =
          model->AddFolder(parent, parent->children().size(), label);
      AddNodes(model, folder, *children, depth + 1, added);
      if (folder->children().empty()) {
        model->Remove(folder, bookmarks::metrics::BookmarkEditSource::kUser,
                      FROM_HERE);
      } else {
        ++added.folders;
      }
      continue;
    }
    const std::string* link = node->FindString("url");
    const GURL address(link ? *link : std::string());
    if (!MayImport(address)) {
      continue;
    }
    if (model->IsBookmarked(address)) {
      ++added.skipped;
      continue;
    }
    model->AddURL(parent, parent->children().size(), label, address);
    ++added.bookmarks;
  }
}

bookmarks::BookmarkModel* ModelFor(content::WebUI* web_ui) {
  bookmarks::BookmarkModel* model = BookmarkModelFactory::GetForBrowserContext(
      Profile::FromWebUI(web_ui)->GetOriginalProfile());
  return model && model->loaded() ? model : nullptr;
}

size_t BookmarksIn(content::WebUI* web_ui) {
  bookmarks::BookmarkModel* model = ModelFor(web_ui);
  return model ? model->GetUniqueUrls().size() : 0;
}

std::string NameOf(Profile* profile) {
  ProfileAttributesEntry* entry =
      g_browser_process->profile_manager()
          ->GetProfileAttributesStorage()
          .GetProfileAttributesWithPath(
              profile->GetOriginalProfile()->GetPath());
  return entry ? base::UTF16ToUTF8(entry->GetLocalProfileName())
               : std::string();
}

}  // namespace

KiteStartHandler::KiteStartHandler() = default;
KiteStartHandler::~KiteStartHandler() {
  StopWatching();
}

void KiteStartHandler::RegisterMessages() {
  const auto on = [this](const char* name,
                         void (KiteStartHandler::*handle)(
                             const base::ListValue&)) {
    web_ui()->RegisterMessageCallback(
        name, base::BindRepeating(handle, base::Unretained(this)));
  };
  on("kiteStartGet", &KiteStartHandler::HandleGet);
  on("kiteStartName", &KiteStartHandler::HandleName);
  on("kiteStartDefault", &KiteStartHandler::HandleDefault);
  on("kiteImportSources", &KiteStartHandler::HandleSources);
  on("kiteImportRun", &KiteStartHandler::HandleRun);
  on("kiteImportAdd", &KiteStartHandler::HandleAdd);
  on("kiteImportUndo", &KiteStartHandler::HandleUndo);
}

void KiteStartHandler::OnJavascriptDisallowed() {
  weak_factory_.InvalidateWeakPtrs();
  StopWatching();
}

void KiteStartHandler::HandleGet(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  base::MakeRefCounted<shell_integration::DefaultBrowserWorker>()
      ->StartCheckIsDefault(base::BindOnce(&KiteStartHandler::OnDefaultKnown,
                                           weak_factory_.GetWeakPtr(),
                                           args[0].GetString()));
}

void KiteStartHandler::HandleName(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  Profile* profile = Profile::FromWebUI(web_ui());
  std::u16string name;
  base::TrimWhitespace(base::UTF8ToUTF16(args[0].GetString()), base::TRIM_ALL,
                       &name);
  if (!name.empty() && name.size() <= kLongestName &&
      !profile->IsOffTheRecord()) {
    profiles::UpdateProfileName(profile, name);
  }
}

void KiteStartHandler::HandleDefault(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  base::MakeRefCounted<shell_integration::DefaultBrowserWorker>()
      ->StartSetAsDefault(base::BindOnce(&KiteStartHandler::OnDefaultKnown,
                                         weak_factory_.GetWeakPtr(),
                                         args[0].GetString()));
}

void KiteStartHandler::OnDefaultKnown(
    const std::string& callback,
    shell_integration::DefaultWebClientState state) {
  base::DictValue answer;
  answer.Set("name", NameOf(Profile::FromWebUI(web_ui())));
  answer.Set("isDefault", state == shell_integration::IS_DEFAULT);
  answer.Set("canBeDefault", shell_integration::CanSetAsDefaultBrowser());
  ResolveJavascriptCallback(base::Value(callback), answer);
}

void KiteStartHandler::HandleSources(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  sources_known_ = false;
  sources_ = std::make_unique<ImporterList>();
  sources_->DetectSourceProfiles(
      g_browser_process->GetApplicationLocale(),
      /*include_interactive_profiles=*/true,
      base::BindOnce(&KiteStartHandler::OnSources, weak_factory_.GetWeakPtr(),
                     args[0].GetString()));
}

void KiteStartHandler::OnSources(const std::string& callback) {
  sources_known_ = true;
  base::ListValue list;
  for (size_t i = 0; i < sources_->count(); ++i) {
    const user_data_importer::SourceProfile& source =
        sources_->GetSourceProfileAt(i);
    base::ListValue items = NamesOf(source.services_supported);
    if (source.importer_type == user_data_importer::TYPE_BOOKMARKS_FILE ||
        items.empty()) {
      continue;
    }
    base::DictValue entry;
    entry.Set("id", static_cast<int>(i));
    entry.Set("name", source.importer_name);
    entry.Set("profile", source.profile);
    entry.Set("items", std::move(items));
    list.Append(std::move(entry));
  }
  ResolveJavascriptCallback(base::Value(callback), list);
}

void KiteStartHandler::HandleRun(const base::ListValue& args) {
  if (args.size() < 3 || !args[0].is_string() || !args[1].is_int() ||
      !args[2].is_list()) {
    return;
  }
  AllowJavascript();
  const int index = args[1].GetInt();
  Profile* profile = Profile::FromWebUI(web_ui());
  if (host_ || !sources_known_ || index < 0 ||
      static_cast<size_t>(index) >= sources_->count() ||
      profile->IsOffTheRecord()) {
    RejectJavascriptCallback(args[0], base::Value());
    return;
  }
  const user_data_importer::SourceProfile& source =
      sources_->GetSourceProfileAt(index);
  const uint16_t items = ItemsIn(args[2].GetList()) & source.services_supported;
  if (!items) {
    RejectJavascriptCallback(args[0], base::Value());
    return;
  }
  import_callback_ = args[0].GetString();
  brought_ = 0;
  bookmarks_before_ = BookmarksIn(web_ui());
  host_ = new ExternalProcessImporterHost();
  host_->set_observer(this);
  host_->StartImportSettings(source, profile, items,
                             new ProfileWriter(profile));
}

void KiteStartHandler::StopWatching() {
  if (host_) {
    host_->set_observer(nullptr);
    host_ = nullptr;
  }
}

void KiteStartHandler::ImportStarted() {}

void KiteStartHandler::ImportItemStarted(user_data_importer::ImportItem item) {}

void KiteStartHandler::ImportItemEnded(user_data_importer::ImportItem item) {
  brought_ |= item;
}

void KiteStartHandler::ImportEnded() {
  StopWatching();
  if (!brought_) {
    RejectJavascriptCallback(base::Value(import_callback_), base::Value());
    return;
  }
  const size_t now = BookmarksIn(web_ui());
  base::DictValue answer;
  answer.Set("items", NamesOf(brought_));
  answer.Set("bookmarks", now > bookmarks_before_
                              ? static_cast<int>(now - bookmarks_before_)
                              : 0);
  ResolveJavascriptCallback(base::Value(import_callback_), answer);
}

void KiteStartHandler::HandleAdd(const base::ListValue& args) {
  if (args.size() < 3 || !args[0].is_string() || !args[1].is_string() ||
      !args[2].is_list()) {
    return;
  }
  AllowJavascript();
  base::DictValue answer;
  bookmarks::BookmarkModel* model = ModelFor(web_ui());
  if (!model) {
    RejectJavascriptCallback(args[0], answer);
    return;
  }
  const bookmarks::BookmarkNode* bar = model->bookmark_bar_node();
  const bookmarks::BookmarkNode* folder =
      model->AddFolder(bar, bar->children().size(),
                       base::UTF8ToUTF16(args[1].GetString()));
  Added added;
  AddNodes(model, folder, args[2].GetList(), 0, added);
  if (folder->children().empty()) {
    model->Remove(folder, bookmarks::metrics::BookmarkEditSource::kUser,
                  FROM_HERE);
  } else {
    answer.Set("id", folder->uuid().AsLowercaseString());
  }
  answer.Set("bookmarks", added.bookmarks);
  answer.Set("folders", added.folders);
  answer.Set("skipped", added.skipped);
  ResolveJavascriptCallback(args[0], answer);
}

void KiteStartHandler::HandleUndo(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  const base::Uuid id = base::Uuid::ParseLowercase(args[0].GetString());
  bookmarks::BookmarkModel* model = ModelFor(web_ui());
  if (!model || !id.is_valid()) {
    return;
  }
  const bookmarks::BookmarkNode* folder = model->GetNodeByUuid(
      id, bookmarks::BookmarkModel::NodeTypeForUuidLookup::
              kLocalOrSyncableNodes);
  if (folder && folder->is_folder() && !model->is_permanent_node(folder)) {
    model->Remove(folder, bookmarks::metrics::BookmarkEditSource::kUser,
                  FROM_HERE);
  }
}
