#include "chrome/browser/kite/sync_bookmarks.h"

#include <array>
#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "base/location.h"
#include "base/memory/raw_ptr.h"
#include "base/strings/utf_string_conversions.h"
#include "base/time/time.h"
#include "base/uuid.h"
#include "components/bookmarks/browser/bookmark_model.h"
#include "components/bookmarks/browser/bookmark_node.h"
#include "components/bookmarks/common/bookmark_metrics.h"
#include "url/gurl.h"

namespace kite {

namespace {

using bookmarks::BookmarkModel;
using bookmarks::BookmarkNode;
using bookmarks::metrics::BookmarkEditSource;

struct Root {
  const char* name;
  raw_ptr<const BookmarkNode> node;
};

std::array<Root, 3> RootsOf(const BookmarkModel* model) {
  return {{{"bar", model->bookmark_bar_node()},
           {"other", model->other_node()},
           {"mobile", model->mobile_node()}}};
}

void ReadFolder(const BookmarkNode* folder,
                const std::string& name,
                BookmarkContents& contents) {
  base::ListValue order;
  for (const std::unique_ptr<BookmarkNode>& child : folder->children()) {
    const std::string id = child->uuid().AsLowercaseString();
    base::DictValue item;
    item.Set("title", base::UTF16ToUTF8(child->GetTitle()));
    item.Set("parent", name);
    if (child->is_url()) {
      item.Set("url", child->url().spec());
    }
    contents.bookmarks.Set(id, std::move(item));
    order.Append(id);
    if (child->is_folder()) {
      ReadFolder(child.get(), id, contents);
    }
  }
  if (!order.empty()) {
    contents.order.Set(name, std::move(order));
  }
}

const BookmarkNode* Find(const BookmarkModel* model, const std::string& id) {
  for (const Root& root : RootsOf(model)) {
    if (id == root.name) {
      return root.node;
    }
  }
  const base::Uuid uuid = base::Uuid::ParseLowercase(id);
  return uuid.is_valid()
             ? model->GetNodeByUuid(
                   uuid,
                   BookmarkModel::NodeTypeForUuidLookup::kLocalOrSyncableNodes)
             : nullptr;
}

enum class Step { kDone, kLater, kNever };

Step PutBookmark(BookmarkModel* model,
                 const std::string& id,
                 const base::DictValue& item,
                 bool& changed) {
  const std::string* parent_id = item.FindString("parent");
  const std::string* title = item.FindString("title");
  const std::string* address = item.FindString("url");
  const base::Uuid uuid = base::Uuid::ParseLowercase(id);
  const GURL url(address ? *address : std::string());
  if (!parent_id || !title || !uuid.is_valid() ||
      (address && !url.is_valid())) {
    return Step::kNever;
  }
  const BookmarkNode* parent = Find(model, *parent_id);
  const BookmarkNode* node = Find(model, id);
  if (node && node->is_permanent_node()) {
    return Step::kNever;
  }
  if (!parent || !parent->is_folder() ||
      (node && parent->HasAncestor(node))) {
    return Step::kLater;
  }
  if (node && node->is_url() != (address != nullptr)) {
    model->Remove(node, BookmarkEditSource::kOther, FROM_HERE);
    node = nullptr;
    changed = true;
  }
  const std::u16string name = base::UTF8ToUTF16(*title);
  if (!node) {
    const size_t end = parent->children().size();
    if (address) {
      model->AddURL(parent, end, name, url, nullptr, std::nullopt, uuid);
    } else {
      model->AddFolder(parent, end, name, nullptr, std::nullopt, uuid);
    }
    changed = true;
    return Step::kDone;
  }
  if (node->GetTitle() != name) {
    model->SetTitle(node, name, BookmarkEditSource::kOther);
    changed = true;
  }
  if (address && node->url() != url) {
    model->SetURL(node, url, BookmarkEditSource::kOther);
    changed = true;
  }
  if (node->parent() != parent) {
    model->Move(node, parent, parent->children().size());
    changed = true;
  }
  return Step::kDone;
}

void PutBookmarks(BookmarkModel* model,
                  const base::DictValue& bookmarks,
                  bool& changed) {
  std::vector<std::pair<std::string, const base::DictValue*>> left;
  for (const auto [id, item] : bookmarks) {
    if (item.is_dict()) {
      left.emplace_back(id, &item.GetDict());
    }
  }
  for (size_t before = left.size() + 1; left.size() < before;) {
    before = left.size();
    std::erase_if(left, [model, &changed](const auto& entry) {
      return PutBookmark(model, entry.first, *entry.second, changed) !=
             Step::kLater;
    });
  }
}

void RemoveBookmarks(BookmarkModel* model,
                     const base::DictValue& bookmarks,
                     bool& changed) {
  for (const auto [id, item] : bookmarks) {
    if (!item.is_none()) {
      continue;
    }
    const BookmarkNode* node = Find(model, id);
    if (node && !node->is_permanent_node()) {
      model->Remove(node, BookmarkEditSource::kOther, FROM_HERE);
      changed = true;
    }
  }
}

void ArrangeBookmarks(BookmarkModel* model,
                      const base::DictValue& order,
                      bool& changed) {
  for (const auto [name, ids] : order) {
    const BookmarkNode* parent = Find(model, name);
    if (!parent || !parent->is_folder() || !ids.is_list()) {
      continue;
    }
    size_t index = 0;
    for (const base::Value& id : ids.GetList()) {
      const BookmarkNode* node =
          id.is_string() ? Find(model, id.GetString()) : nullptr;
      if (!node || node->parent() != parent) {
        continue;
      }
      const std::optional<size_t> current = parent->GetIndexOf(node);
      if (current && *current > index) {
        model->Move(node, parent, index);
        changed = true;
      }
      ++index;
    }
  }
}

}  // namespace

BookmarkContents ReadBookmarks(const BookmarkModel* model) {
  BookmarkContents contents;
  for (const Root& root : RootsOf(model)) {
    ReadFolder(root.node, root.name, contents);
  }
  return contents;
}

bool ApplyBookmarks(BookmarkModel* model,
                    const base::DictValue* bookmarks,
                    const base::DictValue* order) {
  bool changed = false;
  model->BeginExtensiveChanges();
  if (bookmarks) {
    PutBookmarks(model, *bookmarks, changed);
    RemoveBookmarks(model, *bookmarks, changed);
  }
  if (order) {
    ArrangeBookmarks(model, *order, changed);
  }
  model->EndExtensiveChanges();
  return changed;
}

}  // namespace kite
