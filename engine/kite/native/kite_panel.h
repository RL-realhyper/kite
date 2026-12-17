#ifndef CHROME_BROWSER_KITE_KITE_PANEL_H_
#define CHROME_BROWSER_KITE_KITE_PANEL_H_

#include <string_view>

class BrowserWindowInterface;

namespace kite {

void TogglePanel(BrowserWindowInterface* browser, std::string_view view);

void ClosePanel(BrowserWindowInterface* browser);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_KITE_PANEL_H_
