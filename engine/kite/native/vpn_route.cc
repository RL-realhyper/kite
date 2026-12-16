#include "chrome/browser/kite/vpn_route.h"

#include <string_view>
#include <utility>

#include "base/no_destructor.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/strcat.h"
#include "base/strings/utf_string_conversions.h"
#include "components/prefs/pref_service.h"
#include "net/proxy_resolution/proxy_config.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "url/scheme_host_port.h"

namespace kite {

namespace {

constexpr char kProxyHost[] = "127.0.0.1";
constexpr char kProxyUser[] = "kite";
constexpr char kProxyRealm[] = "Kite VPN";
constexpr char kClosedProxy[] = "https://127.0.0.1:1";

constexpr net::NetworkTrafficAnnotationTag kVpnTraffic =
    net::DefineNetworkTrafficAnnotation("kite_vpn", R"(
        semantics {
          sender: "Kite VPN"
          description: "Sends Kite's traffic to its own VPN helper."
          trigger: "The user turned the VPN on."
          data: "All traffic of the browser."
          destination: LOCAL
        }
        policy {
          cookies_allowed: NO
          setting: "The VPN page turns this on and off."
          policy_exception_justification: "Not implemented."
        })");

struct Route {
  bool on = false;
  int port = 0;
  std::string token;
  base::RepeatingClosureList callbacks;
};

Route& CurrentRoute() {
  static base::NoDestructor<Route> route;
  return *route;
}

}  // namespace

void LoadVpnRoute(PrefService* local_state) {
  if (local_state->FindPreference(kVpnOnPrefName) &&
      local_state->GetBoolean(kVpnOnPrefName)) {
    CurrentRoute().on = true;
  }
}

void SetVpnRoute(bool on, int port, const std::string& token) {
  Route& route = CurrentRoute();
  if (route.on == on && route.port == port && route.token == token) {
    return;
  }
  route.on = on;
  route.port = port;
  route.token = token;
  route.callbacks.Notify();
}

bool VpnIsOn() {
  return CurrentRoute().on;
}

std::optional<net::ProxyConfigWithAnnotation> VpnProxyConfig() {
  const Route& route = CurrentRoute();
  if (!route.on) {
    return std::nullopt;
  }
  net::ProxyConfig config;
  config.proxy_rules().ParseFromString(
      route.port > 0 ? base::StrCat({"http://", kProxyHost, ":",
                                     base::NumberToString(route.port)})
                     : std::string(kClosedProxy));
  return net::ProxyConfigWithAnnotation(config, kVpnTraffic);
}

std::optional<net::AuthChallengeInfo> VpnProxyChallenge() {
  const Route& route = CurrentRoute();
  if (!route.on || route.port <= 0) {
    return std::nullopt;
  }
  net::AuthChallengeInfo challenge;
  challenge.is_proxy = true;
  challenge.challenger = url::SchemeHostPort(
      "http", kProxyHost, static_cast<uint16_t>(route.port));
  challenge.scheme = "basic";
  challenge.realm = kProxyRealm;
  challenge.challenge = base::StrCat({"Basic realm=\"", kProxyRealm, "\""});
  return challenge;
}

std::optional<net::AuthCredentials> VpnProxyLogin(
    const net::AuthChallengeInfo& challenge) {
  const std::optional<net::AuthChallengeInfo> expected = VpnProxyChallenge();
  if (!expected || !challenge.is_proxy ||
      challenge.challenger != expected->challenger ||
      challenge.scheme != expected->scheme ||
      challenge.realm != expected->realm) {
    return std::nullopt;
  }
  return net::AuthCredentials(base::ASCIIToUTF16(std::string_view(kProxyUser)),
                              base::ASCIIToUTF16(CurrentRoute().token));
}

base::CallbackListSubscription AddVpnRouteCallback(
    base::RepeatingClosure callback) {
  return CurrentRoute().callbacks.Add(std::move(callback));
}

}  // namespace kite
