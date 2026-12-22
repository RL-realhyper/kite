#ifndef CHROME_BROWSER_KITE_KITE_MENU_ROWS_H_
#define CHROME_BROWSER_KITE_KITE_MENU_ROWS_H_

class BrowserWindowInterface;

namespace views {
class MenuItemView;
}

namespace kite {

inline constexpr int kSidebarRow = 40956;
inline constexpr int kMenuWidth = 320;

void AddSidebarSwitch(views::MenuItemView* row,
                      BrowserWindowInterface* browser);

void AddVpnState(views::MenuItemView* row);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_KITE_MENU_ROWS_H_
