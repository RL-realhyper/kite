#ifndef CHROME_BROWSER_KITE_KITE_POPOVER_H_
#define CHROME_BROWSER_KITE_KITE_POPOVER_H_

#include <string_view>

class BrowserWindowInterface;

namespace views {
class View;
}

namespace kite {

void AnchorPopover(BrowserWindowInterface* browser,
                   std::string_view name,
                   views::View* button);

void TogglePopover(BrowserWindowInterface* browser, std::string_view name);

bool IsPopoverOpen(BrowserWindowInterface* browser, std::string_view name);

void ResizePopover(BrowserWindowInterface* browser, int height);

void ClosePopover(BrowserWindowInterface* browser);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_KITE_POPOVER_H_
