#ifndef CHROME_BROWSER_KITE_SITE_IDENTITY_H_
#define CHROME_BROWSER_KITE_SITE_IDENTITY_H_

#include <string>
#include <string_view>

#include "content/public/browser/web_contents_observer.h"
#include "content/public/browser/web_contents_user_data.h"

class PrefService;

namespace content {
class NavigationHandle;
class WebContents;
}  // namespace content

namespace kite {

inline constexpr char kSiteIdentityPrefName[] = "kite.site_identity";
inline constexpr size_t kMaxUserAgentLength = 400;

bool IsValidUserAgent(std::string_view value);

class SiteIdentity : public content::WebContentsObserver,
                     public content::WebContentsUserData<SiteIdentity> {
 public:
  SiteIdentity(const SiteIdentity&) = delete;
  SiteIdentity& operator=(const SiteIdentity&) = delete;

  ~SiteIdentity() override;

  void DidStartNavigation(content::NavigationHandle* handle) override;

 private:
  friend class content::WebContentsUserData<SiteIdentity>;

  explicit SiteIdentity(content::WebContents* contents);

  bool active_ = false;

  WEB_CONTENTS_USER_DATA_KEY_DECL();
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_SITE_IDENTITY_H_
