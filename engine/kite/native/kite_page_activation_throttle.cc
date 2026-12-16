#include "components/subresource_filter/content/browser/kite_page_activation_throttle.h"

#include "components/subresource_filter/content/browser/subresource_filter_observer_manager.h"
#include "components/subresource_filter/core/common/activation_decision.h"
#include "components/subresource_filter/core/mojom/subresource_filter.mojom.h"
#include "content/public/browser/navigation_handle.h"
#include "content/public/browser/navigation_throttle_registry.h"
#include "content/public/browser/web_contents.h"
#include "url/gurl.h"

namespace subresource_filter {

KitePageActivationThrottle::KitePageActivationThrottle(
    content::NavigationThrottleRegistry& registry,
    SafeBrowsingPageActivationThrottle::Delegate* delegate)
    : content::NavigationThrottle(registry), delegate_(delegate) {}

KitePageActivationThrottle::~KitePageActivationThrottle() = default;

content::NavigationThrottle::ThrottleCheckResult
KitePageActivationThrottle::WillProcessResponse() {
  mojom::ActivationLevel level = mojom::ActivationLevel::kDisabled;
  ActivationDecision decision =
      ActivationDecision::ACTIVATION_CONDITIONS_NOT_MET;
  if (navigation_handle()->GetURL().SchemeIsHTTPOrHTTPS()) {
    level = mojom::ActivationLevel::kEnabled;
    decision = ActivationDecision::ACTIVATED;
  }
  if (delegate_) {
    level = delegate_->OnPageActivationComputed(navigation_handle(), level,
                                                &decision);
  }
  mojom::ActivationState state;
  state.activation_level = level;
  if (level == mojom::ActivationLevel::kDisabled) {
    state.disabled_reason =
        decision == ActivationDecision::URL_ALLOWLISTED
            ? mojom::SubresourceFilterDisabledReason::kUrlAllowlisted
            : mojom::SubresourceFilterDisabledReason::kNoMatchingConfiguration;
  }
  if (auto* observers = SubresourceFilterObserverManager::FromWebContents(
          navigation_handle()->GetWebContents())) {
    observers->NotifyPageActivationComputed(navigation_handle(), state);
  }
  return PROCEED;
}

const char* KitePageActivationThrottle::GetNameForLogging() {
  return "KitePageActivationThrottle";
}

}  // namespace subresource_filter
