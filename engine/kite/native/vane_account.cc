#include "chrome/browser/kite/vane_account.h"

#include <algorithm>
#include <initializer_list>
#include <utility>

#include "base/command_line.h"
#include "base/functional/bind.h"
#include "base/json/json_reader.h"
#include "base/json/json_writer.h"
#include "base/location.h"
#include "base/strings/escape.h"
#include "base/strings/strcat.h"
#include "build/build_config.h"
#include "chrome/browser/browser_process.h"
#include "chrome/browser/net/system_network_context_manager.h"
#include "chrome/browser/profiles/profile.h"
#include "components/prefs/pref_service.h"
#include "net/base/load_flags.h"
#include "net/base/url_util.h"
#include "net/http/http_request_headers.h"
#include "net/http/http_response_headers.h"
#include "net/http/http_status_code.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/shared_url_loader_factory.h"
#include "services/network/public/cpp/simple_url_loader.h"
#include "services/network/public/mojom/fetch_api.mojom.h"
#include "services/network/public/mojom/url_response_head.mojom.h"
#include "url/origin.h"
#include "url/url_constants.h"

namespace kite {

namespace {

constexpr char kAddress[] = "";
constexpr char kAddressSwitch[] = "kite-vane-address";
constexpr char kServiceKey[] = "kite_vane_account";
constexpr char kSecretPref[] = "kite.vane.account";
constexpr char kClient[] = "kite";
constexpr char kDeviceGrant[] = "urn:ietf:params:oauth:grant-type:device_code";
constexpr char kFormType[] = "application/x-www-form-urlencoded";
constexpr size_t kLongestAnswer = 64 * 1024;
constexpr size_t kLongestCode = 16;
constexpr size_t kLongestText = 200;
constexpr int kUsualPause = 5;
constexpr int kLongestPause = 60;
constexpr int kUsualTime = 600;
constexpr int kLongestTime = 1800;
constexpr base::TimeDelta kLongestWait = base::Seconds(20);
constexpr base::TimeDelta kBetweenChecks = base::Days(1);

constexpr char kDeviceName[] =
#if BUILDFLAG(IS_WIN)
    "Windows";
#elif BUILDFLAG(IS_MAC)
    "macOS";
#elif BUILDFLAG(IS_ANDROID)
    "Android";
#else
    "Linux";
#endif

constexpr net::NetworkTrafficAnnotationTag kTraffic =
    net::DefineNetworkTrafficAnnotation("kite_vane_account", R"(
      semantics {
        sender: "Vane account"
        description:
          "Signs Kite in to the person's Vane account and reads the name and "
          "email address on it."
        trigger:
          "The person adds or removes a Vane account in Settings. With an "
          "account, opening Settings checks it at most once a day."
        data: "A sign-in code or token for the account, and the system's name."
        destination: WEBSITE
      }
      policy {
        cookies_allowed: NO
        setting: "Settings, Vane account. Nothing is sent without an account."
        policy_exception_justification: "Not implemented."
      })");

using Field = std::pair<std::string_view, std::string_view>;

GURL Address() {
  const GURL local(base::CommandLine::ForCurrentProcess()->GetSwitchValueASCII(
      kAddressSwitch));
  if (local.is_valid() && net::IsLocalhost(local)) {
    return local;
  }
  const GURL address(kAddress);
  return address.SchemeIs(url::kHttpsScheme) ? address : GURL();
}

std::string Form(std::initializer_list<Field> fields) {
  std::string form;
  for (const auto& [name, value] : fields) {
    base::StrAppend(&form, {form.empty() ? "" : "&", name, "=",
                            base::EscapeQueryParamValue(value, true)});
  }
  return form;
}

std::string Text(const std::optional<base::DictValue>& details,
                 std::string_view name) {
  const std::string* text = details ? details->FindString(name) : nullptr;
  return text ? *text : std::string();
}

std::string Short(const std::string& text) {
  return text.size() <= kLongestText ? text : std::string();
}

std::unique_ptr<network::SimpleURLLoader> LoaderFor(const GURL& address,
                                                    const std::string& form,
                                                    const std::string& token) {
  auto request = std::make_unique<network::ResourceRequest>();
  request->url = address;
  request->credentials_mode = network::mojom::CredentialsMode::kOmit;
  request->redirect_mode = network::mojom::RedirectMode::kError;
  request->load_flags = net::LOAD_BYPASS_CACHE | net::LOAD_DISABLE_CACHE;
  if (form.empty()) {
    request->headers.SetHeader(net::HttpRequestHeaders::kAuthorization,
                               base::StrCat({"Bearer ", token}));
  } else {
    request->method = net::HttpRequestHeaders::kPostMethod;
  }
  auto loader =
      network::SimpleURLLoader::Create(std::move(request), kTraffic);
  loader->SetAllowHttpErrorResults(true);
  loader->SetTimeoutDuration(kLongestWait);
  if (!form.empty()) {
    loader->AttachStringForUpload(form, kFormType);
  }
  return loader;
}

scoped_refptr<network::SharedURLLoaderFactory> Network() {
  return g_browser_process->system_network_context_manager()
      ->GetSharedURLLoaderFactory();
}

std::string ProblemOf(int status) {
  return status ? "server_problem" : "offline";
}

}  // namespace

VaneAccount* VaneAccount::For(Profile* profile) {
  if (!profile->IsRegularProfile()) {
    return nullptr;
  }
  if (!profile->GetUserData(kServiceKey)) {
    profile->SetUserData(kServiceKey, std::make_unique<VaneAccount>(profile));
  }
  return static_cast<VaneAccount*>(profile->GetUserData(kServiceKey));
}

VaneAccount::VaneAccount(Profile* profile)
    : profile_(profile->GetWeakPtr()), address_(Address()) {
  if (address_.is_valid()) {
    secrets_.Prepare(base::BindOnce(&VaneAccount::OnSecretsReady,
                                    weak_factory_.GetWeakPtr()));
  }
}

VaneAccount::~VaneAccount() = default;

base::DictValue VaneAccount::Snapshot() const {
  base::DictValue result;
  result.Set("available", address_.is_valid());
  result.Set("state", loaded_ ? state_ : "starting");
  result.Set("problem", problem_);
  result.Set("code", code_);
  result.Set("page", state_ == "waiting" || !address_.is_valid()
                         ? page_
                         : address_.Resolve("/account").spec());
  result.Set("name", name_);
  result.Set("email", email_);
  return result;
}

base::CallbackListSubscription VaneAccount::AddCallback(
    base::RepeatingClosure callback) {
  return callbacks_.Add(std::move(callback));
}

void VaneAccount::Change(const std::string& state, const std::string& problem) {
  state_ = state;
  problem_ = problem;
  if (state_ != "waiting") {
    timer_.Stop();
    code_.clear();
    page_.clear();
    ticket_.clear();
  }
  callbacks_.Notify();
}

void VaneAccount::OnSecretsReady() {
  loaded_ = true;
  std::optional<base::DictValue> saved;
  if (profile_) {
    if (const std::optional<std::string> opened =
            secrets_.Open(profile_->GetPrefs()->GetString(kSecretPref))) {
      saved = base::JSONReader::ReadDict(*opened, base::JSON_PARSE_RFC);
    }
  }
  if (Text(saved, "address") == address_.spec()) {
    token_ = Text(saved, "token");
  }
  if (token_.empty()) {
    Change("none");
    return;
  }
  name_ = Text(saved, "name");
  email_ = Text(saved, "email");
  Change("added");
  const base::TimeDelta since =
      base::Time::Now() - base::Time::FromSecondsSinceUnixEpoch(
                              saved->FindDouble("checked").value_or(0));
  if (since < base::TimeDelta() || since >= kBetweenChecks) {
    Ask("userinfo", std::string(),
        base::BindOnce(&VaneAccount::OnPerson, base::Unretained(this)));
  }
}

void VaneAccount::Ask(std::string_view place,
                      const std::string& form,
                      Answer answer) {
  loader_ =
      LoaderFor(address_.Resolve(base::StrCat({"/api/", place})), form, token_);
  loader_->DownloadToString(
      Network().get(),
      base::BindOnce(&VaneAccount::OnAnswer, base::Unretained(this),
                     std::move(answer)),
      kLongestAnswer);
}

void VaneAccount::OnAnswer(Answer answer, std::optional<std::string> text) {
  const network::mojom::URLResponseHead* head = loader_->ResponseInfo();
  const int status =
      head && head->headers ? head->headers->response_code() : 0;
  loader_.reset();
  std::move(answer).Run(
      status, text ? base::JSONReader::ReadDict(*text, base::JSON_PARSE_RFC)
                   : std::nullopt);
}

void VaneAccount::Add() {
  if (!address_.is_valid() || !loaded_ || state_ != "none") {
    return;
  }
  Change("starting");
  Ask("device", Form({{"client_id", kClient}, {"device_name", kDeviceName}}),
      base::BindOnce(&VaneAccount::OnStarted, base::Unretained(this)));
}

void VaneAccount::OnStarted(int status,
                            std::optional<base::DictValue> details) {
  const GURL page(Text(details, "verification_uri_complete"));
  const std::string ticket = Text(details, "device_code");
  const std::string code = Text(details, "user_code");
  if (status != net::HTTP_OK || ticket.empty() || code.empty() ||
      code.size() > kLongestCode || !url::IsSameOriginWith(page, address_)) {
    Change("none", ProblemOf(status));
    return;
  }
  ticket_ = ticket;
  code_ = code;
  page_ = page.spec();
  pause_ = base::Seconds(std::clamp(
      details->FindInt("interval").value_or(kUsualPause), 1, kLongestPause));
  ends_ = base::TimeTicks::Now() +
          base::Seconds(
              std::clamp(details->FindInt("expires_in").value_or(kUsualTime),
                         kLongestPause, kLongestTime));
  Change("waiting");
  AskLater();
}

void VaneAccount::AskLater() {
  timer_.Start(FROM_HERE, pause_,
               base::BindOnce(&VaneAccount::AskForToken,
                              base::Unretained(this)));
}

void VaneAccount::AskForToken() {
  if (base::TimeTicks::Now() > ends_) {
    Change("none", "expired");
    return;
  }
  Ask("token",
      Form({{"grant_type", kDeviceGrant},
            {"device_code", ticket_},
            {"client_id", kClient}}),
      base::BindOnce(&VaneAccount::OnToken, base::Unretained(this)));
}

void VaneAccount::OnToken(int status, std::optional<base::DictValue> details) {
  if (status == net::HTTP_OK) {
    token_ = Text(details, "access_token");
    if (token_.empty()) {
      Change("none", "server_problem");
      return;
    }
    Ask("userinfo", std::string(),
        base::BindOnce(&VaneAccount::OnPerson, base::Unretained(this)));
    return;
  }
  const std::string error = Text(details, "error");
  if (error == "access_denied") {
    Change("none", "denied");
  } else if (error == "expired_token" || error == "invalid_grant") {
    Change("none", "expired");
  } else {
    if (error == "slow_down") {
      pause_ += base::Seconds(kUsualPause);
    }
    AskLater();
  }
}

void VaneAccount::OnPerson(int status, std::optional<base::DictValue> details) {
  if (status == net::HTTP_OK && details) {
    name_ = Short(Text(details, "name"));
    email_ = Short(Text(details, "email"));
    Save();
    Change("added");
  } else if (status == net::HTTP_UNAUTHORIZED) {
    Forget();
    Change("none", "signed_out");
  } else if (state_ != "added") {
    SignOut();
    Forget();
    Change("none", ProblemOf(status));
  }
}

void VaneAccount::Cancel() {
  if (state_ != "starting" && state_ != "waiting") {
    return;
  }
  loader_.reset();
  SignOut();
  Forget();
  Change("none");
}

void VaneAccount::Remove() {
  loader_.reset();
  SignOut();
  Forget();
  Change("none");
}

void VaneAccount::SignOut() {
  if (token_.empty()) {
    return;
  }
  auto loader = LoaderFor(
      address_.Resolve("/api/revoke"),
      Form({{"token", token_}, {"client_id", kClient}}), std::string());
  network::SimpleURLLoader* sender = loader.get();
  sender->DownloadToString(
      Network().get(),
      base::BindOnce([](std::unique_ptr<network::SimpleURLLoader>,
                        std::optional<std::string>) {},
                     std::move(loader)),
      kLongestAnswer);
}

void VaneAccount::Save() {
  base::DictValue details;
  details.Set("address", address_.spec());
  details.Set("token", token_);
  details.Set("checked", base::Time::Now().InSecondsFSinceUnixEpoch());
  details.Set("name", name_);
  details.Set("email", email_);
  const std::optional<std::string> opened = base::WriteJson(details);
  const std::optional<std::string> locked =
      opened ? secrets_.Lock(*opened) : std::nullopt;
  if (locked && profile_) {
    profile_->GetPrefs()->SetString(kSecretPref, *locked);
  }
}

void VaneAccount::Forget() {
  token_.clear();
  name_.clear();
  email_.clear();
  if (profile_) {
    profile_->GetPrefs()->ClearPref(kSecretPref);
  }
}

}  // namespace kite
