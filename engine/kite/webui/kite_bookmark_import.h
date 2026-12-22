#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_BOOKMARK_IMPORT_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_BOOKMARK_IMPORT_H_

#include <optional>
#include <string>

#include "base/values.h"

namespace bookmarks {
class BookmarkModel;
}

namespace kite {

std::optional<base::DictValue> AddImportedBookmarks(
    bookmarks::BookmarkModel* model,
    const std::string& folder_name,
    const base::ListValue& nodes);
void RemoveImportedBookmarks(bookmarks::BookmarkModel* model,
                             const std::string& folder_id);

}  // namespace kite

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_BOOKMARK_IMPORT_H_
