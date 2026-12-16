#ifndef COMPONENTS_SUBRESOURCE_FILTER_CONTENT_BROWSER_KITE_PAGE_ACTIVATION_THROTTLE_H_
#define COMPONENTS_SUBRESOURCE_FILTER_CONTENT_BROWSER_KITE_PAGE_ACTIVATION_THROTTLE_H_

#include "base/memory/raw_ptr.h"
#include "components/subresource_filter/content/browser/safe_browsing_page_activation_throttle.h"
#include "content/public/browser/navigation_throttle.h"

namespace subresource_filter {

class KitePageActivationThrottle : public content::NavigationThrottle {
 public:
  KitePageActivationThrottle(
      content::NavigationThrottleRegistry& registry,
      SafeBrowsingPageActivationThrottle::Delegate* delegate);

  KitePageActivationThrottle(const KitePageActivationThrottle&) = delete;
  KitePageActivationThrottle& operator=(const KitePageActivationThrottle&) =
      delete;

  ~KitePageActivationThrottle() override;

  ThrottleCheckResult WillProcessResponse() override;
  const char* GetNameForLogging() override;

 private:
  raw_ptr<SafeBrowsingPageActivationThrottle::Delegate> delegate_;
};

}  // namespace subresource_filter

#endif  // COMPONENTS_SUBRESOURCE_FILTER_CONTENT_BROWSER_KITE_PAGE_ACTIVATION_THROTTLE_H_
