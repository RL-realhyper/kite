#ifndef CHROME_BROWSER_KITE_KITE_PANEL_H_
#define CHROME_BROWSER_KITE_KITE_PANEL_H_

#include <string_view>

class BrowserWindowInterface;
class CommandUpdater;

namespace kite {

void TogglePanel(BrowserWindowInterface* browser, std::string_view view);

void CloseDockedPanel(BrowserWindowInterface* browser);

bool IsPanelCommand(int command);

bool RunPanelCommand(BrowserWindowInterface* browser, int command);

void EnablePanelCommands(CommandUpdater* commands, bool enabled);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_KITE_PANEL_H_
