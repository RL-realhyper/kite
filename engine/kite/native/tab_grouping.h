#ifndef CHROME_BROWSER_KITE_TAB_GROUPING_H_
#define CHROME_BROWSER_KITE_TAB_GROUPING_H_

class BrowserWindowInterface;

namespace content {
class WebContents;
}

namespace kite {

void GroupWithRelatedTabs(BrowserWindowInterface* browser,
                          content::WebContents* opened);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_TAB_GROUPING_H_
