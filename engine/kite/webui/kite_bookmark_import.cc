#include "chrome/browser/ui/webui/kite/kite_bookmark_import.h"

#include <stddef.h>

#include "base/location.h"
#include "base/strings/utf_string_conversions.h"
#include "base/uuid.h"
#include "build/build_config.h"
#include "components/bookmarks/browser/bookmark_model.h"
#include "components/bookmarks/browser/bookmark_node.h"
#include "components/bookmarks/common/bookmark_metrics.h"
#include "url/gurl.h"

namespace kite {

namespace {

constexpr int kDeepest = 32;
constexpr int kMostBookmarks = 100000;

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

void Remove(bookmarks::BookmarkModel* model,
            const bookmarks::BookmarkNode* folder) {
  model->Remove(folder, bookmarks::metrics::BookmarkEditSource::kUser,
                FROM_HERE);
}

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
        Remove(model, folder);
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

const bookmarks::BookmarkNode* PlaceFor(bookmarks::BookmarkModel* model) {
#if BUILDFLAG(IS_ANDROID)
  return model->mobile_node();
#else
  return model->bookmark_bar_node();
#endif
}

}  // namespace

std::optional<base::DictValue> AddImportedBookmarks(
    bookmarks::BookmarkModel* model,
    const std::string& folder_name,
    const base::ListValue& nodes) {
  if (!model) {
    return std::nullopt;
  }
  const bookmarks::BookmarkNode* place = PlaceFor(model);
  const bookmarks::BookmarkNode* folder = model->AddFolder(
      place, place->children().size(), base::UTF8ToUTF16(folder_name));
  Added added;
  AddNodes(model, folder, nodes, 0, added);
  base::DictValue answer;
  if (folder->children().empty()) {
    Remove(model, folder);
  } else {
    answer.Set("id", folder->uuid().AsLowercaseString());
  }
  answer.Set("bookmarks", added.bookmarks);
  answer.Set("folders", added.folders);
  answer.Set("skipped", added.skipped);
  return answer;
}

void RemoveImportedBookmarks(bookmarks::BookmarkModel* model,
                             const std::string& folder_id) {
  const base::Uuid id = base::Uuid::ParseLowercase(folder_id);
  if (!model || !id.is_valid()) {
    return;
  }
  const bookmarks::BookmarkNode* folder = model->GetNodeByUuid(
      id, bookmarks::BookmarkModel::NodeTypeForUuidLookup::
              kLocalOrSyncableNodes);
  if (folder && folder->is_folder() && !model->is_permanent_node(folder)) {
    Remove(model, folder);
  }
}

}  // namespace kite
