#ifndef COMPONENTS_SUBRESOURCE_FILTER_CONTENT_BROWSER_KITE_BLOCKED_COUNT_H_
#define COMPONENTS_SUBRESOURCE_FILTER_CONTENT_BROWSER_KITE_BLOCKED_COUNT_H_

#include "base/callback_list.h"
#include "base/functional/callback.h"
#include "content/public/browser/web_contents_observer.h"
#include "content/public/browser/web_contents_user_data.h"

class PrefService;

namespace content {
class Page;
class WebContents;
}  // namespace content

namespace subresource_filter {

class KiteBlockedCount : public content::WebContentsUserData<KiteBlockedCount>,
                         public content::WebContentsObserver {
 public:
  KiteBlockedCount(const KiteBlockedCount&) = delete;
  KiteBlockedCount& operator=(const KiteBlockedCount&) = delete;
  ~KiteBlockedCount() override;

  static KiteBlockedCount* For(content::WebContents* contents);
  static void Add(content::Page& page, int blocked);
  static int ThisWeek(PrefService* prefs);

  static base::CallbackListSubscription AddChangeCallback(
      base::RepeatingClosure callback);

  int count() const { return count_; }
  base::CallbackListSubscription AddCallback(base::RepeatingClosure callback);

 private:
  friend class content::WebContentsUserData<KiteBlockedCount>;

  explicit KiteBlockedCount(content::WebContents* contents);

  void PrimaryPageChanged(content::Page& page) override;
  void Changed();

  int count_ = 0;
  base::RepeatingClosureList callbacks_;

  WEB_CONTENTS_USER_DATA_KEY_DECL();
};

}  // namespace subresource_filter

#endif  // COMPONENTS_SUBRESOURCE_FILTER_CONTENT_BROWSER_KITE_BLOCKED_COUNT_H_
