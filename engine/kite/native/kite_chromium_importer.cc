#include "chrome/utility/importer/kite_chromium_importer.h"

#include <map>
#include <optional>
#include <set>
#include <string_view>
#include <tuple>
#include <utility>

#include "base/containers/span.h"
#include "base/files/file_util.h"
#include "base/json/json_reader.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/string_util.h"
#include "base/strings/utf_string_conversions.h"
#include "base/time/time.h"
#include "base/values.h"
#include "chrome/common/importer/importer_bridge.h"
#include "chrome/grit/generated_resources.h"
#include "components/favicon_base/favicon_usage_data.h"
#include "components/user_data_importer/common/importer_data_types.h"
#include "components/user_data_importer/common/importer_url_row.h"
#include "components/user_data_importer/content/favicon_reencode.h"
#include "sql/database.h"
#include "sql/statement.h"
#include "url/gurl.h"

namespace {

using user_data_importer::ImportedBookmarkEntry;
using user_data_importer::ImporterURLRow;
using user_data_importer::SearchEngineInfo;

inline constexpr sql::Database::Tag kDatabaseTag{"FirefoxImporter"};

constexpr const char* kDatabaseParts[] = {"", "-journal", "-wal"};
constexpr const char* kBookmarkFiles[] = {"Bookmarks", "AccountBookmarks"};
constexpr const char* kBookmarkRoots[] = {"bookmark_bar", "other", "synced"};
constexpr const char* kBrowserOnlySchemes[] = {
    "about", "brave",   "chrome", "chrome-extension", "chrome-untrusted",
    "edge",  "extension", "opera", "vivaldi"};

bool WorksInKite(const GURL& url) {
  if (!url.is_valid()) {
    return false;
  }
  for (const char* scheme : kBrowserOnlySchemes) {
    if (url.SchemeIs(scheme)) {
      return false;
    }
  }
  return true;
}

base::Time AddedTime(const base::DictValue& item) {
  const std::string* text = item.FindString("date_added");
  int64_t microseconds = 0;
  if (!text || !base::StringToInt64(*text, &microseconds) ||
      microseconds <= 0) {
    return base::Time::Now();
  }
  return base::Time::FromDeltaSinceWindowsEpoch(
      base::Microseconds(microseconds));
}

std::u16string TitleOf(const base::DictValue& item) {
  const std::string* name = item.FindString("name");
  return name ? base::UTF8ToUTF16(*name) : std::u16string();
}

class BookmarkReader {
 public:
  void ReadFile(const base::FilePath& file) {
    std::string text;
    if (!base::ReadFileToString(file, &text)) {
      return;
    }
    std::optional<base::DictValue> contents =
        base::JSONReader::ReadDict(text, base::JSON_PARSE_RFC);
    const base::DictValue* roots =
        contents ? contents->FindDict("roots") : nullptr;
    if (!roots) {
      return;
    }
    for (const char* root : kBookmarkRoots) {
      if (const base::DictValue* folder = roots->FindDict(root)) {
        in_toolbar_ = std::string_view(root) == "bookmark_bar";
        ReadFolder(*folder, {TitleOf(*folder)});
      }
    }
  }

  const std::vector<ImportedBookmarkEntry>& entries() const { return entries_; }

 private:
  void ReadFolder(const base::DictValue& folder,
                  const std::vector<std::u16string>& path) {
    const base::ListValue* children = folder.FindList("children");
    if (!children) {
      return;
    }
    for (const base::Value& child : *children) {
      if (!child.is_dict()) {
        continue;
      }
      const base::DictValue& item = child.GetDict();
      const std::string* type = item.FindString("type");
      if (type && *type == "folder") {
        const base::ListValue* inside = item.FindList("children");
        if (!inside || inside->empty()) {
          Add(item, path, GURL(), true);
          continue;
        }
        std::vector<std::u16string> inner = path;
        inner.push_back(TitleOf(item));
        ReadFolder(item, inner);
      } else if (const std::string* address = item.FindString("url")) {
        GURL url(*address);
        if (WorksInKite(url)) {
          Add(item, path, url, false);
        }
      }
    }
  }

  void Add(const base::DictValue& item,
           const std::vector<std::u16string>& path,
           const GURL& url,
           bool is_folder) {
    ImportedBookmarkEntry entry;
    entry.in_toolbar = in_toolbar_;
    entry.is_folder = is_folder;
    entry.url = url;
    entry.path = path;
    entry.title = TitleOf(item);
    entry.creation_time = AddedTime(item);
    if (seen_.emplace(entry.path, entry.title, url.spec()).second) {
      entries_.push_back(std::move(entry));
    }
  }

  bool in_toolbar_ = false;
  std::vector<ImportedBookmarkEntry> entries_;
  std::set<std::tuple<std::vector<std::u16string>, std::u16string, std::string>>
      seen_;
};

}  // namespace

KiteChromiumImporter::KiteChromiumImporter() = default;

KiteChromiumImporter::~KiteChromiumImporter() = default;

void KiteChromiumImporter::StartImport(
    const user_data_importer::SourceProfile& source_profile,
    uint16_t items,
    ImporterBridge* bridge) {
  bridge_ = bridge;
  source_path_ = source_profile.source_path;
  browser_name_ = source_profile.importer_name;

  bridge_->NotifyStarted();
  if (!copies_.CreateUniqueTempDir()) {
    bridge_->NotifyEnded();
    return;
  }
  if ((items & user_data_importer::HISTORY) && !cancelled()) {
    bridge_->NotifyItemStarted(user_data_importer::HISTORY);
    ImportHistory();
    bridge_->NotifyItemEnded(user_data_importer::HISTORY);
  }
  if ((items & user_data_importer::FAVORITES) && !cancelled()) {
    bridge_->NotifyItemStarted(user_data_importer::FAVORITES);
    ImportBookmarks();
    bridge_->NotifyItemEnded(user_data_importer::FAVORITES);
  }
  if ((items & user_data_importer::SEARCH_ENGINES) && !cancelled()) {
    bridge_->NotifyItemStarted(user_data_importer::SEARCH_ENGINES);
    ImportSearchEngines();
    bridge_->NotifyItemEnded(user_data_importer::SEARCH_ENGINES);
  }
  bridge_->NotifyEnded();
}

void KiteChromiumImporter::ImportHistory() {
  const base::FilePath file = CopyDatabase("History");
  sql::Database db(kDatabaseTag);
  if (file.empty() || !db.Open(file)) {
    return;
  }
  sql::Statement pages(db.GetUniqueStatement(
      "SELECT url, title, visit_count, typed_count, last_visit_time "
      "FROM urls WHERE hidden = 0 AND last_visit_time > 0"));
  if (!pages.is_valid()) {
    return;
  }
  std::vector<ImporterURLRow> rows;
  while (pages.Step() && !cancelled()) {
    GURL url(pages.ColumnStringView(0));
    if (!WorksInKite(url)) {
      continue;
    }
    ImporterURLRow row(url);
    row.title = pages.ColumnString16(1);
    row.visit_count = pages.ColumnInt(2);
    row.typed_count = pages.ColumnInt(3);
    row.last_visit = pages.ColumnTime(4);
    row.hidden = false;
    rows.push_back(std::move(row));
  }
  if (!rows.empty() && !cancelled()) {
    bridge_->SetHistoryItems(rows, user_data_importer::VISIT_SOURCE_BROWSED);
  }
}

void KiteChromiumImporter::ImportBookmarks() {
  BookmarkReader reader;
  for (const char* name : kBookmarkFiles) {
    reader.ReadFile(source_path_.AppendASCII(name));
  }
  if (reader.entries().empty() || cancelled()) {
    return;
  }
  bridge_->AddBookmarks(reader.entries(),
                        bridge_->GetLocalizedString(IDS_BOOKMARK_GROUP) +
                            u" (" + browser_name_ + u")");
  ImportIcons(reader.entries());
}

void KiteChromiumImporter::ImportIcons(
    const std::vector<ImportedBookmarkEntry>& bookmarks) {
  const base::FilePath file = CopyDatabase("Favicons");
  sql::Database db(kDatabaseTag);
  if (file.empty() || !db.Open(file)) {
    return;
  }
  sql::Statement icon(db.GetUniqueStatement(
      "SELECT favicons.id, favicons.url, favicon_bitmaps.image_data "
      "FROM icon_mapping "
      "INNER JOIN favicons ON favicons.id = icon_mapping.icon_id "
      "INNER JOIN favicon_bitmaps ON favicon_bitmaps.icon_id = favicons.id "
      "WHERE icon_mapping.page_url = ? "
      "AND length(favicon_bitmaps.image_data) > 0 "
      "ORDER BY abs(favicon_bitmaps.width - 32) LIMIT 1"));
  if (!icon.is_valid()) {
    return;
  }
  favicon_base::FaviconUsageDataList icons;
  std::map<int64_t, size_t> known;
  for (const ImportedBookmarkEntry& bookmark : bookmarks) {
    if (cancelled()) {
      return;
    }
    if (bookmark.is_folder) {
      continue;
    }
    icon.Reset(true);
    icon.BindString(0, bookmark.url.spec());
    if (!icon.Step()) {
      continue;
    }
    const int64_t id = icon.ColumnInt64(0);
    if (auto it = known.find(id); it != known.end()) {
      icons[it->second].urls.insert(bookmark.url);
      continue;
    }
    favicon_base::FaviconUsageData usage;
    usage.favicon_url = GURL(icon.ColumnStringView(1));
    const std::vector<uint8_t> picture = icon.ColumnBlobAsVector(2);
    std::optional<std::vector<uint8_t>> png =
        importer::ReencodeFavicon(base::as_byte_span(picture));
    if (!usage.favicon_url.is_valid() || !png) {
      continue;
    }
    usage.png_data = *std::move(png);
    usage.urls.insert(bookmark.url);
    known[id] = icons.size();
    icons.push_back(std::move(usage));
  }
  if (!icons.empty()) {
    bridge_->SetFavicons(icons);
  }
}

void KiteChromiumImporter::ImportSearchEngines() {
  const base::FilePath file = CopyDatabase("Web Data");
  sql::Database db(kDatabaseTag);
  if (file.empty() || !db.Open(file)) {
    return;
  }
  sql::Statement saved(db.GetUniqueStatement(
      "SELECT url, keyword, short_name FROM keywords "
      "WHERE prepopulate_id = 0 AND safe_for_autoreplace = 0"));
  if (!saved.is_valid()) {
    return;
  }
  std::vector<SearchEngineInfo> engines;
  while (saved.Step() && !cancelled()) {
    std::string address = saved.ColumnString(0);
    base::ReplaceSubstringsAfterOffset(&address, 0, "{searchTerms}", "%s");
    base::ReplaceSubstringsAfterOffset(&address, 0, "{inputEncoding}", "UTF-8");
    if (!base::StartsWith(address, "http") ||
        address.find("%s") == std::string::npos ||
        address.find('{') != std::string::npos) {
      continue;
    }
    SearchEngineInfo engine;
    engine.url = base::UTF8ToUTF16(address);
    engine.keyword = saved.ColumnString16(1);
    engine.display_name = saved.ColumnString16(2);
    engines.push_back(std::move(engine));
  }
  if (!engines.empty() && !cancelled()) {
    bridge_->SetKeywords(engines, false);
  }
}

base::FilePath KiteChromiumImporter::CopyDatabase(const std::string& name) {
  base::FilePath copied;
  for (const char* part : kDatabaseParts) {
    const base::FilePath from = source_path_.AppendASCII(name + part);
    if (!base::PathExists(from)) {
      continue;
    }
    const base::FilePath to = copies_.GetPath().AppendASCII(name + part);
    if (!base::CopyFile(from, to)) {
      return base::FilePath();
    }
    if (copied.empty()) {
      copied = to;
    }
  }
  return copied;
}
