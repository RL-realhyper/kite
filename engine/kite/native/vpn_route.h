#ifndef CHROME_BROWSER_KITE_VPN_ROUTE_H_
#define CHROME_BROWSER_KITE_VPN_ROUTE_H_

#include <optional>
#include <string>

#include "base/callback_list.h"
#include "base/functional/callback_forward.h"
#include "net/base/auth.h"
#include "net/proxy_resolution/proxy_config_with_annotation.h"

class PrefService;

namespace kite {

inline constexpr char kVpnOnPrefName[] = "kite.vpn.on";
inline constexpr char kVpnBlackHoleDns[] = "https://127.0.0.1:1/dns-query";

void LoadVpnRoute(PrefService* local_state);
void SetVpnRoute(bool on, int port, const std::string& token);
bool VpnIsOn();
std::optional<net::ProxyConfigWithAnnotation> VpnProxyConfig();
std::optional<net::AuthChallengeInfo> VpnProxyChallenge();
std::optional<net::AuthCredentials> VpnProxyLogin(
    const net::AuthChallengeInfo& challenge);
base::CallbackListSubscription AddVpnRouteCallback(
    base::RepeatingClosure callback);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_VPN_ROUTE_H_
