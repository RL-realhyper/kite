#ifndef CHROME_BROWSER_KITE_CONTAINERS_H_
#define CHROME_BROWSER_KITE_CONTAINERS_H_

#include <cstdint>
#include <map>
#include <string>

#include "base/memory/scoped_refptr.h"
#include "base/time/time.h"
#include "base/values.h"
#include "third_party/skia/include/core/SkColor.h"

class BrowserWindowInterface;
class GURL;
class Profile;
struct NavigateParams;

namespace content {
class SiteInstance;
class WebContents;
}  // namespace content

namespace kite {

inline constexpr char kContainerKey[] = "kite_container";
inline constexpr char kContainersPrefName[] = "kite.containers";

base::ListValue DefaultContainers();
bool IsContainerId(const std::string& id);
std::string ContainerOf(content::WebContents* contents);
SkColor ContainerColor(Profile* profile, const std::string& id);
std::u16string ContainerName(Profile* profile, const std::string& id);

scoped_refptr<content::SiteInstance> ContainerSiteInstance(
    Profile* profile,
    const std::string& id,
    const GURL& url);
scoped_refptr<content::SiteInstance> SiteInstanceForLink(
    const NavigateParams& params,
    const GURL& url);
scoped_refptr<content::SiteInstance> SiteInstanceForRestoredTab(
    Profile* profile,
    const std::map<std::string, std::string>& extra_data);

void LeaveContainerForBrowserPages(NavigateParams& params);
void OpenInContainer(BrowserWindowInterface* browser,
                     const std::string& id,
                     const GURL& url);

void ClearContainers(Profile* profile,
                     uint64_t remove_mask,
                     base::Time begin,
                     base::Time end);
void ForgetContainer(Profile* profile, const std::string& id);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_CONTAINERS_H_
