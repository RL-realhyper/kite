#ifndef CHROME_BROWSER_KITE_TOOLBAR_BUTTONS_H_
#define CHROME_BROWSER_KITE_TOOLBAR_BUTTONS_H_

#include <memory>
#include <vector>

class BrowserWindowInterface;
class ToolbarButton;

namespace kite {

std::vector<std::unique_ptr<ToolbarButton>> CreateToolbarButtons(
    BrowserWindowInterface* browser);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_TOOLBAR_BUTTONS_H_
