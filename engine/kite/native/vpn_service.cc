#include "chrome/browser/kite/vpn_service.h"

#include <utility>
#include <vector>

#include "base/base64.h"
#include "base/functional/bind.h"
#include "base/functional/callback_helpers.h"
#include "base/functional/function_ref.h"
#include "base/json/json_reader.h"
#include "base/json/json_writer.h"
#include "base/strings/string_util.h"
#include "base/time/time.h"
#include "build/build_config.h"
#include "chrome/browser/browser_process.h"
#include "chrome/browser/kite/vpn_helper_process.h"
#include "chrome/browser/kite/vpn_route.h"
#include "chrome/browser/net/stub_resolver_config_reader.h"
#include "chrome/browser/net/system_network_context_manager.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/profiles/profile_manager.h"
#include "chrome/browser/renderer_preferences_util.h"
#include "chrome/browser/ui/tab_contents/tab_contents_iterator.h"
#include "components/os_crypt/async/browser/os_crypt_async.h"
#include "components/os_crypt/async/common/encryptor.h"
#include "components/prefs/pref_registry_simple.h"
#include "components/prefs/pref_service.h"
#include "components/tabs/public/tab_interface.h"
#include "content/public/browser/navigation_controller.h"
#include "content/public/browser/navigation_entry.h"
#include "content/public/browser/reload_type.h"
#include "content/public/browser/storage_partition.h"
#include "content/public/browser/web_contents.h"
#include "content/public/common/page_type.h"
#include "net/base/network_anonymization_key.h"
#include "services/network/public/mojom/network_context.mojom.h"

namespace kite {

namespace {

constexpr char kSecretPrefName[] = "kite.vpn.secret";
constexpr char kRoutePrefName[] = "kite.vpn.route";
constexpr char kHelperProblem[] = "helper_problem";
constexpr size_t kAccountLength = 16;
constexpr int kEveryFilter = 63;
constexpr base::TimeDelta kRestartDelay = base::Seconds(2);
constexpr base::TimeDelta kIdleDelay = base::Minutes(2);

PrefService* LocalState() {
  return g_browser_process->local_state();
}

void ForEachNetwork(
    base::FunctionRef<void(network::mojom::NetworkContext*)> use) {
  if (auto* system = g_browser_process->system_network_context_manager()) {
    use(system->GetContext());
  }
  ProfileManager* manager = g_browser_process->profile_manager();
  if (!manager) {
    return;
  }
  for (Profile* loaded : manager->GetLoadedProfiles()) {
    std::vector<Profile*> profiles = loaded->GetAllOffTheRecordProfiles();
    profiles.push_back(loaded);
    for (Profile* profile : profiles) {
      profile->ForEachLoadedStoragePartition(
          [use](content::StoragePartition* partition) {
            use(partition->GetNetworkContext());
          });
    }
  }
}

void CloseOldConnections() {
  const std::optional<net::AuthChallengeInfo> challenge = VpnProxyChallenge();
  std::optional<net::AuthCredentials> login;
  if (challenge) {
    login = VpnProxyLogin(*challenge);
  }
  ForEachNetwork([&](network::mojom::NetworkContext* network) {
    if (login) {
      network->AddAuthCacheEntry(*challenge, net::NetworkAnonymizationKey(),
                                 *login, base::DoNothing());
    }
    network->CloseAllConnections(base::DoNothing());
  });
}

void UpdateCallsAndNames() {
  SystemNetworkContextManager::GetStubResolverConfigReader()
      ->UpdateNetworkService(false);
  tabs::ForEachTabInterface([](tabs::TabInterface* tab) {
    content::WebContents* contents = tab->GetContents();
    renderer_preferences_util::UpdateFromSystemSettings(
        contents->GetMutableRendererPrefs(),
        Profile::FromBrowserContext(contents->GetBrowserContext()));
    contents->SyncRendererPrefs();
    return true;
  });
}

void ReloadFailedPages() {
  tabs::ForEachTabInterface([](tabs::TabInterface* tab) {
    content::NavigationController& controller =
        tab->GetContents()->GetController();
    content::NavigationEntry* entry = controller.GetLastCommittedEntry();
    if (entry && entry->GetPageType() == content::PAGE_TYPE_ERROR) {
      controller.Reload(content::ReloadType::NORMAL, false);
    }
    return true;
  });
}

std::string TextIn(const base::DictValue& values, std::string_view name) {
  const std::string* text = values.FindString(name);
  return text ? *text : std::string();
}

bool IsLocation(const std::string& value) {
  return !value.empty() && value.size() <= 16 &&
         base::ContainsOnlyChars(value, "abcdefghijklmnopqrstuvwxyz-");
}

bool IsTransport(const std::string& value) {
  return value == "auto" || value == "udp" || value == "tcp";
}

}  // namespace

VpnService& VpnService::Get() {
  static base::NoDestructor<VpnService> service;
  return *service;
}

void VpnService::RegisterPrefs(PrefRegistrySimple* registry) {
  registry->RegisterBooleanPref(kVpnOnPrefName, false);
  registry->RegisterStringPref(kSecretPrefName, std::string());
  registry->RegisterDictionaryPref(kRoutePrefName);
}

VpnService::VpnService() = default;

VpnService::~VpnService() = default;

void VpnService::Start() {
  if (VpnIsOn()) {
    state_ = "connecting";
  }
  g_browser_process->os_crypt_async()->GetInstance(base::BindOnce(
      &VpnService::OnEncryptorReady, weak_factory_.GetWeakPtr()));
}

void VpnService::OnEncryptorReady(
    scoped_refptr<os_crypt_async::Encryptor> encryptor) {
  encryptor_ = std::move(encryptor);
  loaded_ = true;
  std::string sealed;
  std::string opened;
  if (base::Base64Decode(LocalState()->GetString(kSecretPrefName), &sealed) &&
      !sealed.empty() && encryptor_ &&
      encryptor_->DecryptString(sealed, &opened)) {
    credentials_ = base::JSONReader::ReadDict(opened, base::JSON_PARSE_RFC);
#if BUILDFLAG(IS_LINUX)
    sealed_ = !sealed.starts_with("v10");
#endif
  }
  if (VpnIsOn()) {
    if (credentials_) {
      SendConnect();
    } else {
      state_ = "failed";
      problem_ = "signed_out";
    }
  }
  Changed();
}

void VpnService::SaveCredentials(const base::DictValue& credentials) {
  credentials_ = credentials.Clone();
  std::optional<std::string> opened = base::WriteJson(credentials);
  std::string sealed;
  if (!opened || !encryptor_ || !encryptor_->EncryptString(*opened, &sealed)) {
    sealed_ = false;
    return;
  }
#if BUILDFLAG(IS_LINUX)
  sealed_ = !sealed.starts_with("v10");
#else
  sealed_ = true;
#endif
  LocalState()->SetString(kSecretPrefName, base::Base64Encode(sealed));
}

void VpnService::ForgetCredentials() {
  credentials_.reset();
  expiry_ = 0;
  sealed_ = true;
  LocalState()->ClearPref(kSecretPrefName);
  LocalState()->CommitPendingWrite();
}

base::DictValue VpnService::Snapshot() const {
  base::DictValue result;
  result.Set("ready", loaded_);
  result.Set("on", VpnIsOn());
  result.Set("state", state_);
  result.Set("problem", problem_);
  result.Set("country", country_);
  result.Set("city", city_);
  result.Set("server", server_);
  result.Set("verified", verified_);
  result.Set("signedIn", credentials_.has_value());
  result.Set("device",
             credentials_ ? TextIn(*credentials_, "deviceName") : std::string());
  result.Set("sealed", sealed_);
  result.Set("expiry", expiry_);
  result.Set("route", LocalState()->GetDict(kRoutePrefName).Clone());
  return result;
}

base::CallbackListSubscription VpnService::AddCallback(
    base::RepeatingClosure callback) {
  return callbacks_.Add(std::move(callback));
}

void VpnService::Changed() {
  callbacks_.Notify();
}

void VpnService::Command(const std::string& name,
                         base::DictValue details,
                         Reply reply) {
  if (!helper_) {
    helper_ = std::make_unique<VpnHelperProcess>(
        base::BindRepeating(&VpnService::OnMessage,
                            weak_factory_.GetWeakPtr()),
        base::BindOnce(&VpnService::OnHelperExit, weak_factory_.GetWeakPtr()));
  }
  const int id = ++last_id_;
  replies_[id] = std::move(reply);
  details.Set("id", id);
  details.Set("command", name);
  helper_->Send(details);
  idle_timer_.Start(FROM_HERE, kIdleDelay,
                    base::BindOnce(&VpnService::CloseIdleHelper,
                                   base::Unretained(this)));
}

void VpnService::CloseIdleHelper() {
  if (!VpnIsOn() && replies_.empty()) {
    helper_.reset();
  }
}

void VpnService::OnMessage(base::DictValue message) {
  if (const base::DictValue* state = message.FindDict("state")) {
    OnState(*state);
    return;
  }
  auto found = replies_.find(message.FindInt("id").value_or(0));
  if (found == replies_.end()) {
    return;
  }
  Reply reply = std::move(found->second);
  replies_.erase(found);
  base::Value* result = message.Find("result");
  std::move(reply).Run(TextIn(message, "problem"),
                       result ? std::move(*result) : base::Value());
}

void VpnService::OnHelperExit() {
  helper_.reset();
  std::map<int, Reply> replies = std::exchange(replies_, {});
  for (auto& [id, reply] : replies) {
    std::move(reply).Run(kHelperProblem, base::Value());
  }
  if (!VpnIsOn()) {
    return;
  }
  SetVpnRoute(true, 0, std::string());
  state_ = "reconnecting";
  problem_ = kHelperProblem;
  verified_ = false;
  restart_timer_.Start(
      FROM_HERE, kRestartDelay,
      base::BindOnce(&VpnService::SendConnect, base::Unretained(this)));
  Changed();
}

void VpnService::OnState(const base::DictValue& state) {
  if (!VpnIsOn()) {
    return;
  }
  const bool was_connected = state_ == "connected";
  state_ = TextIn(state, "state");
  problem_ = TextIn(state, "problem");
  verified_ = state.FindBool("verified").value_or(false);
  if (const std::string country = TextIn(state, "country"); !country.empty()) {
    country_ = country;
    city_ = TextIn(state, "city");
  }
  server_ = TextIn(state, "server");
  if (state_ == "off") {
    state_ = "connecting";
    SetVpnRoute(true, 0, std::string());
  } else {
    SetVpnRoute(true, state.FindInt("port").value_or(0),
                TextIn(state, "token"));
  }
  if (state_ == "connected" && !was_connected) {
    CloseOldConnections();
    ReloadFailedPages();
    base::DictValue details;
    details.Set("credentials", credentials_->Clone());
    Command("account", std::move(details),
            base::BindOnce(&VpnService::OnExpiry, weak_factory_.GetWeakPtr()));
  }
  Changed();
}

void VpnService::OnExpiry(const std::string& problem, base::Value result) {
  if (problem.empty() && result.is_dict()) {
    expiry_ = result.GetDict().FindDouble("expiry").value_or(0);
    Changed();
  }
}

void VpnService::Locations(Reply reply) {
  Command("locations", base::DictValue(), std::move(reply));
}

void VpnService::SignIn(const std::string& account, Reply reply) {
  if (account.size() != kAccountLength ||
      !base::ContainsOnlyChars(account, "0123456789")) {
    std::move(reply).Run("invalid_account", base::Value());
    return;
  }
  if (!loaded_ || credentials_) {
    std::move(reply).Run(kHelperProblem, base::Value());
    return;
  }
  base::DictValue details;
  details.Set("account", account);
  Command("signIn", std::move(details),
          base::BindOnce(&VpnService::OnSignedIn, weak_factory_.GetWeakPtr(),
                         std::move(reply)));
}

void VpnService::OnSignedIn(Reply reply,
                            const std::string& problem,
                            base::Value result) {
  const base::DictValue* credentials =
      result.is_dict() ? result.GetDict().FindDict("credentials") : nullptr;
  if (!problem.empty() || !credentials) {
    std::move(reply).Run(problem.empty() ? kHelperProblem : problem,
                         base::Value());
    return;
  }
  SaveCredentials(*credentials);
  expiry_ = result.GetDict().FindDouble("expiry").value_or(0);
  Changed();
  std::move(reply).Run(std::string(), base::Value());
}

void VpnService::SignOut(Reply reply) {
  if (!credentials_) {
    std::move(reply).Run(std::string(), base::Value());
    return;
  }
  Disconnect();
  base::DictValue details;
  details.Set("credentials", credentials_->Clone());
  ForgetCredentials();
  Command("signOut", std::move(details), std::move(reply));
  Changed();
}

bool VpnService::Connect(const base::DictValue& route) {
  const std::string location = TextIn(route, "location");
  const std::string transport = TextIn(route, "transport");
  const int blocking = route.FindInt("blocking").value_or(0);
  if (!credentials_ || !IsLocation(location) || !IsTransport(transport) ||
      blocking < 0 || blocking > kEveryFilter) {
    return false;
  }
  base::DictValue chosen;
  chosen.Set("location", location);
  chosen.Set("transport", transport);
  chosen.Set("blocking", blocking);
  LocalState()->SetDict(kRoutePrefName, std::move(chosen));
  state_ = "connecting";
  problem_.clear();
  country_.clear();
  city_.clear();
  verified_ = false;
  SetOn(true);
  SendConnect();
  Changed();
  return true;
}

void VpnService::SendConnect() {
  if (!VpnIsOn() || !credentials_) {
    return;
  }
  base::DictValue details;
  details.Set("credentials", credentials_->Clone());
  details.Set("route", LocalState()->GetDict(kRoutePrefName).Clone());
  Command("connect", std::move(details), base::DoNothing());
}

void VpnService::Disconnect() {
  if (!VpnIsOn()) {
    return;
  }
  restart_timer_.Stop();
  state_ = "off";
  problem_.clear();
  country_.clear();
  city_.clear();
  server_.clear();
  verified_ = false;
  SetOn(false);
  Command("disconnect", base::DictValue(), base::DoNothing());
  Changed();
}

void VpnService::SetOn(bool on) {
  LocalState()->SetBoolean(kVpnOnPrefName, on);
  LocalState()->CommitPendingWrite();
  SetVpnRoute(on, 0, std::string());
  CloseOldConnections();
  UpdateCallsAndNames();
}

}  // namespace kite
