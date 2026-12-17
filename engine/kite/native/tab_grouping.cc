#include "chrome/browser/kite/tab_grouping.h"

#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "base/functional/bind.h"
#include "base/location.h"
#include "base/memory/weak_ptr.h"
#include "base/strings/string_util.h"
#include "base/strings/utf_string_conversions.h"
#include "base/task/single_thread_task_runner.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/tabs/tab_group_model.h"
#include "chrome/browser/ui/tabs/tab_strip_model.h"
#include "components/prefs/pref_service.h"
#include "components/tab_groups/tab_group_id.h"
#include "components/tab_groups/tab_group_visual_data.h"
#include "components/tabs/public/tab_group.h"
#include "components/tabs/public/tab_interface.h"
#include "content/public/browser/web_contents.h"
#include "url/gurl.h"

namespace kite {

namespace {

constexpr size_t kRelatedTabs = 2;

bool IsWebsite(content::WebContents* contents) {
  return contents && contents->GetVisibleURL().SchemeIsHTTPOrHTTPS();
}

std::u16string NameFor(content::WebContents* page) {
  const std::string host = page->GetVisibleURL().GetHost();
  std::string_view name = host;
  if (base::StartsWith(name, "www.")) {
    name.remove_prefix(4);
  }
  return base::UTF8ToUTF16(name.substr(0, 40));
}

void Group(base::WeakPtr<BrowserWindowInterface> browser,
           base::WeakPtr<content::WebContents> opened) {
  if (!browser || !IsWebsite(opened.get()) ||
      !browser->GetProfile()->GetPrefs()->GetBoolean("kite.group_tabs")) {
    return;
  }
  TabStripModel* strip = browser->GetTabStripModel();
  const int index = strip->GetIndexOfWebContents(opened.get());
  if (!strip->SupportsTabGroups() || index == TabStripModel::kNoTab ||
      strip->IsTabPinned(index) || strip->GetTabGroupForTab(index)) {
    return;
  }
  tabs::TabInterface* opener = strip->GetOpenerOfTabAt(index);
  const int opener_index =
      opener ? strip->GetIndexOfTab(opener) : TabStripModel::kNoTab;
  if (opener_index == TabStripModel::kNoTab ||
      !IsWebsite(opener->GetContents())) {
    return;
  }
  if (const std::optional<tab_groups::TabGroupId> group =
          strip->GetTabGroupForTab(opener_index)) {
    strip->AddToExistingGroup({index}, *group);
    return;
  }
  std::vector<int> together;
  size_t related = 0;
  for (int i = 0; i < strip->count(); ++i) {
    if (strip->IsTabPinned(i) || strip->GetTabGroupForTab(i)) {
      continue;
    }
    const bool from_opener = strip->GetOpenerOfTabAt(i) == opener &&
                             IsWebsite(strip->GetWebContentsAt(i));
    if (from_opener) {
      ++related;
    }
    if (from_opener || i == opener_index) {
      together.push_back(i);
    }
  }
  if (related < kRelatedTabs) {
    return;
  }
  const std::u16string name = NameFor(opener->GetContents());
  const tab_groups::TabGroupId group = strip->AddToNewGroup(together);
  strip->ChangeTabGroupVisuals(
      group, tab_groups::TabGroupVisualData(
                 name, strip->group_model()
                           ->GetTabGroup(group)
                           ->visual_data()
                           ->color()));
}

}  // namespace

void GroupWithRelatedTabs(BrowserWindowInterface* browser,
                          content::WebContents* opened) {
  base::SingleThreadTaskRunner::GetCurrentDefault()->PostTask(
      FROM_HERE, base::BindOnce(&Group, browser->GetWeakPtr(),
                                opened->GetWeakPtr()));
}

}  // namespace kite
