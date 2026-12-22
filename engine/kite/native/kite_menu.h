#ifndef CHROME_BROWSER_KITE_KITE_MENU_H_
#define CHROME_BROWSER_KITE_KITE_MENU_H_

#include <memory>
#include <vector>

class BrowserWindowInterface;

namespace ui {
class SimpleMenuModel;
}

namespace kite {

using Submenus = std::vector<std::unique_ptr<ui::SimpleMenuModel>>;

bool HasSeveralProfiles();

bool IsMenuCommand(int command_id);

void AddSpaceItems(ui::SimpleMenuModel* menu,
                   Submenus& submenus,
                   BrowserWindowInterface* browser);

void AddViewItems(ui::SimpleMenuModel* menu,
                  Submenus& submenus,
                  BrowserWindowInterface* browser);

void AddToolItems(ui::SimpleMenuModel* menu);

void AddHelpItems(ui::SimpleMenuModel* menu,
                  Submenus& submenus,
                  BrowserWindowInterface* browser);

void DressMenu(ui::SimpleMenuModel* menu);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_KITE_MENU_H_
