#ifndef CHROME_BROWSER_KITE_SYNC_BOOKMARKS_H_
#define CHROME_BROWSER_KITE_SYNC_BOOKMARKS_H_

#include "base/values.h"

namespace bookmarks {
class BookmarkModel;
}

namespace kite {

struct BookmarkContents {
  base::DictValue bookmarks;
  base::DictValue order;
};

BookmarkContents ReadBookmarks(const bookmarks::BookmarkModel* model);

bool ApplyBookmarks(bookmarks::BookmarkModel* model,
                    const base::DictValue* bookmarks,
                    const base::DictValue* order);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_SYNC_BOOKMARKS_H_
