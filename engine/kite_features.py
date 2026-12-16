import gzip
import hashlib
import json
import shutil


class FeatureError(Exception):
    pass


SHIELD_BUILD_GN = """import("//tools/grit/grit_rule.gni")

grit("resources") {
  source = "kite_shield_resources.grd"
  outputs = [
    "grit/kite_shield_resources.h",
    "kite_shield_resources.pak",
  ]
  output_dir = "$root_gen_dir/chrome"
}
"""

SHIELD_GRD = """<?xml version="1.0" encoding="UTF-8"?>
<grit latest_public_release="0" current_release="1">
  <outputs>
    <output filename="grit/kite_shield_resources.h" type="rc_header">
      <emit emit_type='prepend'></emit>
    </output>
    <output filename="kite_shield_resources.pak" type="data_package" />
  </outputs>
  <release seq="1">
    <includes>
      <include name="IDR_KITE_SHIELD_RULES" file="rules.bin" type="BINDATA" compress="gzip" />
    </includes>
  </release>
</grit>
"""

KITE_RESOURCE_ID = '  "<(SHARED_INTERMEDIATE_DIR)/chrome/browser/resources/kite/resources.grd": {\n'
SHIELD_RESOURCE_ID = """  "chrome/browser/resources/kite_shield/kite_shield_resources.grd": {
    "includes": [12780],
  },

"""

NATIVE_FILES = {
    "site_identity.cc": "chrome/browser/kite",
    "site_identity.h": "chrome/browser/kite",
    "tab_zoom.h": "chrome/browser/kite",
    "vpn_helper_process.cc": "chrome/browser/kite",
    "vpn_helper_process.h": "chrome/browser/kite",
    "vpn_route.cc": "chrome/browser/kite",
    "vpn_route.h": "chrome/browser/kite",
    "vpn_service.cc": "chrome/browser/kite",
    "vpn_service.h": "chrome/browser/kite",
    "kite_page_activation_throttle.cc": "components/subresource_filter/content/browser",
    "kite_page_activation_throttle.h": "components/subresource_filter/content/browser",
}

RULESET_CREATED = "          subresource_filter::SafeBrowsingRulesetPublisher::Factory());\n"

SAFE_BROWSING_THROTTLE = """    registry.AddThrottle(std::make_unique<SafeBrowsingPageActivationThrottle>(
        registry, profile_interaction_manager_.get(), database_manager_));
  }
"""

KITE_THROTTLE = """    registry.AddThrottle(std::make_unique<SafeBrowsingPageActivationThrottle>(
        registry, profile_interaction_manager_.get(), database_manager_));
  } else if (IsInSubresourceFilterRoot(&navigation_handle) && dealer_handle_) {
    registry.AddThrottle(std::make_unique<KitePageActivationThrottle>(
        registry, profile_interaction_manager_.get()));
  }
"""

TAB_SHOWN = """    UpdateFastResizeForContentViews(original_fast_resize);
  } else if (tab_change_in_split_view) {
"""

KITE_TAB_SHOWN = """    UpdateFastResizeForContentViews(original_fast_resize);
    if (old_contents && !active_tab->IsSplit()) {
      kite::ZoomIntoTab(new_contents);
    }
  } else if (tab_change_in_split_view) {
"""

PAGES = [
    ("IDC_KITE_WORKSPACES", 40950, "workspaces", "Workspaces", "kNewWindowIcon"),
    ("IDC_KITE_SCRATCHPAD", 40951, "scratchpad", "Scratchpad", "kNotesIcon"),
    ("IDC_KITE_SHIELD", 40952, "shield", "Shield and site identity", "kSecurityIcon"),
    ("IDC_KITE_VPN", 40953, "vpn", "VPN", "kVpnKeyFilledIcon"),
]

VPN_HELPER_GN = """copy("kite_vpn") {
  _name = "kite-vpn"
  if (target_os == "win") {
    _name += ".exe"
  }
  sources = [ "helper/${target_os}-${target_cpu}/$_name" ]
  outputs = [ "$root_out_dir/{{source_file_part}}" ]
}
"""

VPN_HELPERS = [
    "linux-x64/kite-vpn",
    "linux-arm64/kite-vpn",
    "win-x64/kite-vpn.exe",
    "win-arm64/kite-vpn.exe",
    "mac-x64/kite-vpn",
    "mac-arm64/kite-vpn",
]

PROXY_CHANGED = """  for (const auto& proxy_config_client : proxy_config_client_set_) {
    switch (availability) {
"""

PROXY_STARTED = """  if (availability != net::ProxyConfigService::CONFIG_PENDING)
    network_context_params->initial_proxy_config = proxy_config;
"""

DNS_SENT = """    content::GetNetworkService()->ConfigureStubHostResolver(
        insecure_dns_mode, GetHappyEyeballsV3Enabled(), secure_dns_mode,
        doh_config, additional_dns_query_types_enabled,
        fallback_doh_nameservers);
"""

KITE_DNS_SENT = """    const bool kite_vpn = kite::VpnIsOn();
    content::GetNetworkService()->ConfigureStubHostResolver(
        insecure_dns_mode, GetHappyEyeballsV3Enabled(),
        kite_vpn ? net::SecureDnsMode::kSecure : secure_dns_mode,
        kite_vpn
            ? net::DnsOverHttpsConfig::FromStringLax(kite::kVpnBlackHoleDns)
            : doh_config,
        additional_dns_query_types_enabled,
        kite_vpn ? std::vector<net::IPEndPoint>() : fallback_doh_nameservers);
"""

CALL_SETTINGS = """  if (pref_service->IsManagedPreference(
          prefs::kWebRTCPostQuantumKeyAgreement)) {
"""

KITE_CALL_SETTINGS = """  if (kite::VpnIsOn()) {
    prefs->webrtc_ip_handling_policy =
        blink::mojom::WebRtcIpHandlingPolicy::kDisableNonProxiedUdp;
    prefs->webrtc_ip_handling_urls.clear();
  }
"""

LOGIN_START = """    content::LoginDelegate::LoginAuthRequiredCallback auth_required_callback) {
#if BUILDFLAG(IS_CHROMEOS)
  // Negotiate challenge is handled via GSSAPI library, which can not receive
"""

KITE_LOGIN = """  if (std::optional<net::AuthCredentials> kite_login =
          kite::VpnProxyLogin(auth_info)) {
    if (!first_auth_attempt) {
      return nullptr;
    }
    base::SequencedTaskRunner::GetCurrentDefault()->PostTask(
        FROM_HERE,
        base::BindOnce(std::move(auth_required_callback), kite_login));
    return std::make_unique<content::LoginDelegate>();
  }
"""

DOWNLOADS_ITEM = """  AddItemWithStringIdAndVectorIcon(
      this, IDC_SHOW_DOWNLOADS, IDS_SHOW_DOWNLOADS,
"""


def read(path):
    if not path.is_file():
        raise FeatureError(f"missing {path}")
    with open(path, encoding="utf-8", newline="") as handle:
        return handle.read()


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as handle:
        handle.write(text)


def replace_once(path, old, new):
    text = read(path)
    if new in text:
        return
    if text.count(old) != 1:
        raise FeatureError(f"expected text not found exactly once in {path}: {old.strip()[:80]}")
    write(path, text.replace(old, new, 1))


def add_after(path, start, anchor, addition):
    text = read(path)
    if text.count(start) != 1:
        raise FeatureError(f"expected {start.strip()[:60]} exactly once in {path}")
    at = text.find(anchor, text.index(start))
    if at < 0:
        raise FeatureError(f"{anchor.strip()[:60]} not found after {start.strip()[:60]} in {path}")
    end = at + len(anchor)
    if text.startswith(addition, end):
        return
    write(path, text[:end] + addition + text[end:])


def add_include(path, neighbour, header):
    line = f'#include "{neighbour}"\n'
    replace_once(path, line, f'{line}#include "{header}"\n')


def copy_native_files(src, kite):
    for name, folder in NATIVE_FILES.items():
        target = src / folder / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(kite / "engine/kite/native" / name, target)


def shield_rules(kite):
    details = json.loads(read(kite / "engine/shield/rules.json"))
    data = gzip.decompress((kite / "engine/shield/rules.bin.gz").read_bytes())
    if hashlib.sha256(data).hexdigest() != details["sha256"]:
        raise FeatureError("engine/shield/rules.bin.gz does not match rules.json; run node tools/shield-rules.mjs")
    return details, data


def add_shield(src, kite):
    details, data = shield_rules(kite)
    folder = src / "chrome/browser/resources/kite_shield"
    write(folder / "BUILD.gn", SHIELD_BUILD_GN)
    write(folder / "kite_shield_resources.grd", SHIELD_GRD)
    (folder / "rules.bin").write_bytes(data)
    replace_once(src / "tools/gritsettings/resource_ids.spec", KITE_RESOURCE_ID, SHIELD_RESOURCE_ID + KITE_RESOURCE_ID)
    paks = src / "chrome/chrome_paks.gni"
    replace_once(
        paks,
        '        "$root_gen_dir/chrome/kite_webui_resources.pak",\n',
        '        "$root_gen_dir/chrome/kite_webui_resources.pak",\n'
        '        "$root_gen_dir/chrome/kite_shield_resources.pak",\n',
    )
    replace_once(
        paks,
        '      "//chrome/browser/resources/kite:resources",\n',
        '      "//chrome/browser/resources/kite:resources",\n'
        '      "//chrome/browser/resources/kite_shield:resources",\n',
    )
    process = src / "chrome/browser/browser_process_impl.cc"
    add_include(process, "components/subresource_filter/content/browser/ruleset_service.h", "chrome/grit/kite_shield_resources.h")
    add_include(process, "components/subresource_filter/core/browser/subresource_filter_features.h", "components/subresource_filter/core/browser/ruleset_version.h")
    replace_once(
        process,
        RULESET_CREATED,
        RULESET_CREATED
        + "  subresource_filter::UnindexedRulesetInfo kite_rules;\n"
        + f'  kite_rules.content_version = "kite-{details["version"]}";\n'
        + "  kite_rules.resource_id = IDR_KITE_SHIELD_RULES;\n"
        + "  subresource_filter_ruleset_service_->IndexAndStoreAndPublishRulesetIfNeeded(\n"
        + "      kite_rules);\n",
    )
    add_after(
        src / "chrome/browser/BUILD.gn",
        '    "browser_process_impl.cc",\n',
        "  deps = [\n",
        '    "//chrome/browser/resources/kite_shield:resources",\n',
    )
    component = src / "components/subresource_filter/content/browser"
    replace_once(
        component / "BUILD.gn",
        'static_library("browser") {\n  sources = [\n',
        'static_library("browser") {\n  sources = [\n'
        '    "kite_page_activation_throttle.cc",\n'
        '    "kite_page_activation_throttle.h",\n',
    )
    manager = component / "content_subresource_filter_throttle_manager.cc"
    add_include(
        manager,
        "components/subresource_filter/content/browser/content_subresource_filter_web_contents_helper.h",
        "components/subresource_filter/content/browser/kite_page_activation_throttle.h",
    )
    replace_once(manager, SAFE_BROWSING_THROTTLE, KITE_THROTTLE)
    return details["rules"]


def add_site_identity(src):
    folder = src / "chrome/browser/subresource_filter"
    factory = folder / "chrome_content_subresource_filter_web_contents_helper_factory.cc"
    add_include(factory, "chrome/browser/browser_process.h", "chrome/browser/kite/site_identity.h")
    replace_once(
        factory,
        "    content::WebContents* web_contents) {\n  subresource_filter::RulesetService* ruleset_service =\n",
        "    content::WebContents* web_contents) {\n  kite::SiteIdentity::CreateForWebContents(web_contents);\n"
        "  subresource_filter::RulesetService* ruleset_service =\n",
    )
    replace_once(
        folder / "BUILD.gn",
        '    "chrome_content_subresource_filter_web_contents_helper_factory.cc",\n',
        '    "chrome_content_subresource_filter_web_contents_helper_factory.cc",\n'
        '    "//chrome/browser/kite/site_identity.cc",\n'
        '    "//chrome/browser/kite/site_identity.h",\n',
    )
    add_after(
        folder / "BUILD.gn",
        'source_set("subresource_filter") {\n',
        "  deps = [\n",
        '    "//components/prefs",\n',
    )


def add_tab_zoom(src):
    view = src / "chrome/browser/ui/views/frame/browser_view.cc"
    text = read(view)
    include = '#include "chrome/browser/kite/tab_zoom.h"\n'
    if include not in text:
        first = '#include "chrome/browser/ui/views/frame/browser_view.h"\n'
        if text.count(first) != 1:
            raise FeatureError("browser_view.cc does not start as expected")
        marker = '#include "base/auto_reset.h"\n'
        if text.count(marker) != 1:
            raise FeatureError("browser_view.cc includes changed")
        write(view, text.replace(marker, include + marker, 1))
    replace_once(view, TAB_SHOWN, KITE_TAB_SHOWN)


def add_vpn_helper(src, kite):
    folder = src / "chrome/browser/kite/vpn"
    write(folder / "BUILD.gn", VPN_HELPER_GN)
    for name in VPN_HELPERS:
        built = kite / "vpn-helper/dist" / name
        if not built.is_file():
            raise FeatureError(f"missing {built}; run npm run vpn:build")
        target = folder / "helper" / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(built, target)
        target.chmod(0o755)
    chrome = src / "chrome/BUILD.gn"
    text = read(chrome)
    helper = '"//chrome/browser/kite/vpn:kite_vpn"'
    if helper not in text:
        add_after(chrome, '  executable("chrome_initial") {\n', "    data_deps = []\n", f"    data_deps += [ {helper} ]\n")
    replace_once(
        chrome,
        '      "$root_out_dir/chrome_crashpad_handler",\n      "$root_out_dir/web_app_shortcut_copier",\n',
        '      "$root_out_dir/chrome_crashpad_handler",\n      "$root_out_dir/kite-vpn",\n      "$root_out_dir/web_app_shortcut_copier",\n',
    )
    replace_once(
        chrome,
        '      "//chrome/app_shim:app_mode_loader",\n      "//chrome/browser/web_applications/os_integration/mac:web_app_shortcut_copier",\n',
        '      "//chrome/app_shim:app_mode_loader",\n      "//chrome/browser/kite/vpn:kite_vpn",\n      "//chrome/browser/web_applications/os_integration/mac:web_app_shortcut_copier",\n',
    )
    installer = src / "chrome/installer/mini_installer/chrome.release"
    line = "icudtl.dat: %(VersionDir)s\\\n"
    replace_once(installer, line, line + "kite-vpn.exe: %(VersionDir)s\\\n")
    marker = "  # Installer files (official build only):\n"
    replace_once(
        src / "chrome/tools/build/win/FILES.cfg",
        marker,
        "  {\n    'filename': 'kite-vpn.exe',\n    'buildtype': ['official'],\n    'filegroup': ['default'],\n  },\n" + marker,
    )


def add_vpn_route(src):
    net = src / "chrome/browser/net"
    replace_once(
        net / "BUILD.gn",
        '    "proxy_config_monitor.cc",\n    "proxy_service_factory.cc",\n',
        '    "proxy_config_monitor.cc",\n    "proxy_service_factory.cc",\n'
        '    "//chrome/browser/kite/vpn_route.cc",\n    "//chrome/browser/kite/vpn_route.h",\n',
    )
    header = net / "proxy_config_monitor.h"
    add_include(header, "build/buildflag.h", "base/callback_list.h")
    replace_once(
        header,
        " private:\n  // net::ProxyConfigService::Observer implementation:\n",
        " private:\n  void OnKiteVpnChanged();\n\n  // net::ProxyConfigService::Observer implementation:\n",
    )
    replace_once(
        header,
        "  std::unique_ptr<net::ProxyConfigService> proxy_config_service_;\n",
        "  base::CallbackListSubscription kite_vpn_subscription_;\n"
        "  std::unique_ptr<net::ProxyConfigService> proxy_config_service_;\n",
    )
    monitor = net / "proxy_config_monitor.cc"
    add_include(monitor, "chrome/browser/browser_process.h", "chrome/browser/kite/vpn_route.h")
    add_include(monitor, "base/strings/utf_string_conversions.h", "base/functional/bind.h")
    subscribe = (
        "  kite_vpn_subscription_ = kite::AddVpnRouteCallback(base::BindRepeating(\n"
        "      &ProxyConfigMonitor::OnKiteVpnChanged, base::Unretained(this)));\n"
    )
    observed = "  proxy_config_service_->AddObserver(this);\n}\n\n"
    system = "ProxyConfigMonitor::ProxyConfigMonitor(PrefService* local_state) {\n"
    gone = "ProxyConfigMonitor::~ProxyConfigMonitor() {\n"
    watched = observed.replace("}\n", subscribe + "}\n")
    replace_once(monitor, observed + system, watched + system + "  kite::LoadVpnRoute(local_state);\n")
    replace_once(monitor, observed + gone, watched + gone)
    replace_once(
        monitor,
        PROXY_CHANGED,
        "  if (kite::VpnIsOn()) {\n    OnKiteVpnChanged();\n    return;\n  }\n" + PROXY_CHANGED,
    )
    replace_once(
        monitor,
        PROXY_STARTED,
        PROXY_STARTED
        + "  if (auto kite_vpn = kite::VpnProxyConfig()) {\n"
        + "    network_context_params->initial_proxy_config = *kite_vpn;\n  }\n",
    )
    lazy = "void ProxyConfigMonitor::OnLazyProxyConfigPoll() {\n"
    replace_once(
        monitor,
        lazy,
        "void ProxyConfigMonitor::OnKiteVpnChanged() {\n"
        "  if (auto kite_vpn = kite::VpnProxyConfig()) {\n"
        "    for (const auto& client : proxy_config_client_set_) {\n"
        "      client->OnProxyConfigUpdated(*kite_vpn);\n"
        "    }\n"
        "    return;\n"
        "  }\n"
        "  net::ProxyConfigWithAnnotation config;\n"
        "  const auto availability =\n"
        "      proxy_config_service_->GetLatestProxyConfig(&config);\n"
        "  if (availability != net::ProxyConfigService::CONFIG_PENDING) {\n"
        "    OnProxyConfigChanged(config, availability);\n"
        "  }\n"
        "}\n\n" + lazy,
    )
    dns = net / "stub_resolver_config_reader.cc"
    add_include(dns, "chrome/browser/browser_process.h", "chrome/browser/kite/vpn_route.h")
    replace_once(dns, DNS_SENT, KITE_DNS_SENT)
    replace_once(
        net / "system_network_context_manager.cc",
        "  registry->RegisterIntegerPref(prefs::kMaxConnectionsPerProxy, -1);\n",
        "  registry->RegisterIntegerPref(prefs::kMaxConnectionsPerProxy, 99);\n",
    )


def add_vpn(src, kite):
    add_vpn_helper(src, kite)
    add_vpn_route(src)
    browser = src / "chrome/browser"
    calls = browser / "renderer_preferences_util.cc"
    add_include(calls, "chrome/browser/browser_process.h", "chrome/browser/kite/vpn_route.h")
    replace_once(calls, CALL_SETTINGS, KITE_CALL_SETTINGS + CALL_SETTINGS)
    client = browser / "chrome_content_browser_client.cc"
    add_include(client, "chrome/browser/browser_process.h", "chrome/browser/kite/vpn_route.h")
    first_line, rest = LOGIN_START.split("\n", 1)
    replace_once(client, LOGIN_START, first_line + "\n" + KITE_LOGIN + rest)
    main = browser / "chrome_browser_main.cc"
    add_include(main, "chrome/browser/browser_process.h", "chrome/browser/kite/vpn_service.h")
    started = "  browser_process_->browser_policy_connector()->OnBrowserStarted();\n"
    replace_once(main, started, started + "  kite::VpnService::Get().Start();\n")
    prefs = browser / "prefs/browser_prefs.cc"
    add_include(prefs, "chrome/browser/browser_process_impl.h", "chrome/browser/kite/vpn_service.h")
    registered = "  BrowserProcessImpl::RegisterPrefs(registry);\n"
    replace_once(prefs, registered, registered + "  kite::VpnService::RegisterPrefs(registry);\n")


def add_menu(src):
    ids = src / "chrome/app/chrome_command_ids.h"
    text = read(ids)
    for name, number, _, _, _ in PAGES:
        if name not in text and str(number) in text:
            raise FeatureError(f"command id {number} is already used")
    lines = "".join(f"#define {name} {number}\n" for name, number, _, _, _ in PAGES)
    replace_once(ids, "\n// Spell-check\n", "\n" + lines + "\n// Spell-check\n")
    menu = src / "chrome/browser/ui/toolbar/app_menu_model.cc"
    items = "".join(
        f"  AddItemWithIcon({name}, u\"{label}\",\n"
        f"                  ui::ImageModel::FromVectorIcon(\n"
        f"                      {icon}, ui::kColorMenuIcon,\n"
        f"                      ui::SimpleMenuModel::kDefaultIconSize));\n"
        for name, _, _, label, icon in PAGES
    )
    replace_once(menu, DOWNLOADS_ITEM, items + DOWNLOADS_ITEM)
    controller = src / "chrome/browser/ui/browser_command_controller.cc"
    cases = "".join(
        f'    case {name}:\n      ShowSingletonTab(browser_, GURL("chrome://kite/{page}"));\n      break;\n'
        for name, _, page, _, _ in PAGES
    )
    replace_once(controller, "    case IDC_SHOW_DOWNLOADS:\n", cases + "    case IDC_SHOW_DOWNLOADS:\n")
    enabled = "".join(f"  command_updater_->UpdateCommandEnabled({name}, !guest_session);\n" for name, _, _, _, _ in PAGES)
    downloads = "  command_updater_->UpdateCommandEnabled(IDC_SHOW_DOWNLOADS, true);\n"
    replace_once(controller, downloads, enabled + downloads)


def register_prefs(src):
    line = '  registry->RegisterDictionaryPref("kite.ui");\n'
    replace_once(
        src / "chrome/browser/prefs/browser_prefs.cc",
        line,
        line
        + '  registry->RegisterDictionaryPref("kite.site_identity");\n'
        + '  registry->RegisterDictionaryPref("kite.workspaces");\n',
    )


def apply(src, kite):
    copy_native_files(src, kite)
    rules = add_shield(src, kite)
    add_site_identity(src)
    add_tab_zoom(src)
    add_vpn(src, kite)
    add_menu(src)
    register_prefs(src)
    return rules
