#ifndef CHROME_BROWSER_KITE_ANDROID_BRIDGE_H_
#define CHROME_BROWSER_KITE_ANDROID_BRIDGE_H_

#include <string>

namespace kite {

void StartAndroidBridge();
std::string LockInKeystore(const std::string& opened);
std::string OpenFromKeystore(const std::string& locked);
void SetLookingNearby(bool wanted);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_ANDROID_BRIDGE_H_
