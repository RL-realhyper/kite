#ifndef CHROME_BROWSER_KITE_TOOLBAR_BUTTONS_H_
#define CHROME_BROWSER_KITE_TOOLBAR_BUTTONS_H_

#include <memory>
#include <vector>

class BrowserWindowInterface;
class ToolbarButton;

namespace views {
class View;
}

namespace kite {

std::vector<std::unique_ptr<ToolbarButton>> CreateToolbarButtons(
    BrowserWindowInterface* browser);

std::unique_ptr<views::View> CreateTabStripButtons(
    BrowserWindowInterface* browser);

std::unique_ptr<views::View> CreateSidebarButtons(
    BrowserWindowInterface* browser);

std::unique_ptr<views::View> CreateShieldButton(
    BrowserWindowInterface* browser);

std::unique_ptr<views::View> CreateDownloadsButton(
    BrowserWindowInterface* browser);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_TOOLBAR_BUTTONS_H_
