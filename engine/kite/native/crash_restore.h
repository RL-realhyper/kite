#ifndef CHROME_BROWSER_KITE_CRASH_RESTORE_H_
#define CHROME_BROWSER_KITE_CRASH_RESTORE_H_

class BrowserWindowInterface;

namespace kite {

bool RestoreAfterCrash(BrowserWindowInterface* browser);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_CRASH_RESTORE_H_
