#ifndef CHROME_BROWSER_KITE_ANDROID_BRIDGE_H_
#define CHROME_BROWSER_KITE_ANDROID_BRIDGE_H_

#include <string>

namespace content {
class WebContents;
}

namespace kite {

void StartAndroidBridge();
std::string LockInKeystore(const std::string& opened);
std::string OpenFromKeystore(const std::string& locked);
void SetLookingNearby(bool wanted);
void InstallUpdate(const std::string& file);
bool DownloadUpdate(const std::string& address, const std::string& version);
int UpdateProgress();
std::string UpdateFile();
void ForgetUpdate();
bool WasAppUpdated();
bool ShowWhatsNew();
bool RemindOfUpdate(const std::string& version);
void OpenAndroidSettings(content::WebContents* contents,
                         const std::string& screen);
std::string AndroidLook();
void SetAndroidLook(const std::string& name, const std::string& value);
bool IsDefaultBrowser();
void ChooseDefaultBrowser(content::WebContents* contents);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_ANDROID_BRIDGE_H_
