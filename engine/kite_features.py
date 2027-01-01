import gzip
import hashlib
import json
import re
import shutil

import textfiles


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
      <include name="IDR_KITE_SHIELD_PAGE_GENERIC" file="page-generic.txt" type="BINDATA" compress="false" />
      <include name="IDR_KITE_SHIELD_PAGE_SITES" file="page-sites.txt" type="BINDATA" compress="false" />
      <include name="IDR_KITE_SHIELD_PAGE_SCRIPT" file="page.js" type="BINDATA" compress="false" />
      <include name="IDR_KITE_SHIELD_HIDE" file="hide.js" type="BINDATA" compress="false" />
      <include name="IDR_KITE_SHIELD_PICKER" file="picker.js" type="BINDATA" compress="false" />
      <include name="IDR_KITE_SHIELD_CAPTURE" file="capture.js" type="BINDATA" compress="false" />
    </includes>
  </release>
</grit>
"""

KITE_RESOURCE_ID = '  "<(SHARED_INTERMEDIATE_DIR)/chrome/browser/resources/kite/resources.grd": {\n'
SHIELD_RESOURCE_ID = """  "chrome/browser/resources/kite_shield/kite_shield_resources.grd": {
    "includes": [12780],
  },

"""

PAGE_FILES = ("capture.js", "hide.js", "page-generic.txt", "page-sites.txt", "page.js", "picker.js")
AGENT_INITIALIZE = "  // in the constructor, so we need an Initialize() method.\n  void Initialize();\n"
AGENT_IS_FILTERING_DECLARED = "\n  bool IsFilteringCurrentDocument() const;\n"
AGENT_CONSTRUCT_FILTER = "void SubresourceFilterAgent::ConstructFilter(\n"
AGENT_IS_FILTERING = """bool SubresourceFilterAgent::IsFilteringCurrentDocument() const {
  return filter_for_last_created_document_ &&
         !filter_for_last_created_document_->activation_state()
              .filtering_disabled_for_document;
}

"""
AGENT_CREATED = "    subresource_filter_agent->Initialize();\n"

FIRST_START_HEADER = """#ifndef CHROME_BROWSER_FIRST_RUN_KITE_FIRST_START_H_
#define CHROME_BROWSER_FIRST_RUN_KITE_FIRST_START_H_

namespace first_run {{

inline constexpr char kKiteFirstStart[] = R"kite({preferences})kite";

}}  // namespace first_run

#endif  // CHROME_BROWSER_FIRST_RUN_KITE_FIRST_START_H_
"""
LOAD_FIRST_START = """  if (initial_prefs_path.empty())
    return nullptr;
  auto initial_prefs =
      std::make_unique<installer::InitialPreferences>(initial_prefs_path);
  if (!initial_prefs->read_from_file())
    return nullptr;
  return initial_prefs;
"""
KITE_LOAD_FIRST_START = """  if (!initial_prefs_path.empty()) {
    auto initial_prefs =
        std::make_unique<installer::InitialPreferences>(initial_prefs_path);
    if (initial_prefs->read_from_file()) {
      return initial_prefs;
    }
  }
  return std::make_unique<installer::InitialPreferences>(
      std::string(kKiteFirstStart));
"""

NATIVE_FILES = {
    "farbling_key.cc": "chrome/browser/kite",
    "farbling_key.h": "chrome/browser/kite",
    "element_blocker.cc": "chrome/browser/kite",
    "element_blocker.h": "chrome/browser/kite",
    "link_cleaner.cc": "chrome/browser/kite",
    "link_cleaner.h": "chrome/browser/kite",
    "page_rules.cc": "chrome/renderer/kite",
    "page_rules.h": "chrome/renderer/kite",
    "page_shield.cc": "chrome/renderer/kite",
    "page_shield.h": "chrome/renderer/kite",
    "screenshot_tool.cc": "chrome/browser/kite",
    "screenshot_tool.h": "chrome/browser/kite",
    "site_identity.cc": "chrome/browser/kite",
    "site_identity.h": "chrome/browser/kite",
    "tab_zoom.h": "chrome/browser/kite",
    "helper_process.cc": "chrome/browser/kite",
    "helper_process.h": "chrome/browser/kite",
    "secret_box.cc": "chrome/browser/kite",
    "secret_box.h": "chrome/browser/kite",
    "sync_bookmarks.cc": "chrome/browser/kite",
    "sync_bookmarks.h": "chrome/browser/kite",
    "sync_service.cc": "chrome/browser/kite",
    "sync_service.h": "chrome/browser/kite",
    "update_service.cc": "chrome/browser/kite",
    "translator_service.cc": "chrome/browser/kite",
    "translator_service.h": "chrome/browser/kite",
    "update_service.h": "chrome/browser/kite",
    "vane_account.cc": "chrome/browser/kite",
    "vane_account.h": "chrome/browser/kite",
    "vpn_route.cc": "chrome/browser/kite",
    "vpn_route.h": "chrome/browser/kite",
    "vpn_service.cc": "chrome/browser/kite",
    "vpn_service.h": "chrome/browser/kite",
    "page_motion.cc": "chrome/browser/kite",
    "page_motion.h": "chrome/browser/kite",
    "page_motion_mac.mm": "chrome/browser/kite",
    "tab_grouping.cc": "chrome/browser/kite",
    "tab_grouping.h": "chrome/browser/kite",
    "kite_card.cc": "chrome/browser/kite",
    "kite_card.h": "chrome/browser/kite",
    "kite_menu.cc": "chrome/browser/kite",
    "kite_menu.h": "chrome/browser/kite",
    "kite_menu_rows.cc": "chrome/browser/kite",
    "kite_menu_rows.h": "chrome/browser/kite",
    "kite_popover.cc": "chrome/browser/kite",
    "kite_popover.h": "chrome/browser/kite",
    "toolbar_buttons.cc": "chrome/browser/kite",
    "toolbar_buttons.h": "chrome/browser/kite",
    "kite_password_database.cc": "components/password_manager/core/browser/password_store",
    "kite_password_keys.cc": "components/password_manager/core/browser/password_store",
    "kite_password_keys.h": "components/password_manager/core/browser/password_store",
    "kite_password_lock.cc": "components/password_manager/core/browser/password_store",
    "kite_password_lock.h": "components/password_manager/core/browser/password_store",
    "page_translator.cc": "chrome/browser/kite",
    "page_translator.h": "chrome/browser/kite",
    "password_lock.cc": "chrome/browser/kite",
    "password_lock.h": "chrome/browser/kite",
    "containers.cc": "chrome/browser/kite",
    "crash_restore.cc": "chrome/browser/kite",
    "crash_restore.h": "chrome/browser/kite",
    "new_profile.cc": "chrome/browser/kite",
    "new_profile.h": "chrome/browser/kite",
    "containers.h": "chrome/browser/kite",
    "kite_panel.cc": "chrome/browser/kite",
    "kite_panel.h": "chrome/browser/kite",
    "kite_blocked_count.cc": "components/subresource_filter/content/browser",
    "kite_blocked_count.h": "components/subresource_filter/content/browser",
    "kite_browser_profiles.cc": "chrome/browser/importer",
    "kite_browser_profiles.h": "chrome/browser/importer",
    "kite_chromium_importer.cc": "chrome/utility/importer",
    "kite_chromium_importer.h": "chrome/utility/importer",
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

LOADS_COUNTED = """    mojom::DocumentLoadStatisticsPtr statistics) {
"""

BLOCKED_COUNTED = """  if (page_) {
    KiteBlockedCount::Add(*page_, statistics->num_loads_disallowed);
  }
"""

FILTER_REPORTS = """void WebDocumentSubresourceFilterImpl::ReportDisallowedLoad() {
"""
EVERY_BLOCK_REPORTED = """  if (on_blocked_) {
    on_blocked_.Run();
  }
"""
FILTER_POINTER = """  base::WeakPtr<WebDocumentSubresourceFilterImpl> AsWeakPtr() {
"""
ON_BLOCKED_SET = """  void set_on_blocked(base::RepeatingClosure on_blocked) {
    on_blocked_ = std::move(on_blocked);
  }

"""
FILTER_FIRST_BLOCK = "  base::OnceClosure first_disallowed_load_callback_;\n  base::WeakPtrFactory<WebDocumentSubresourceFilterImpl> weak_ptr_factory_{\n"
ON_BLOCKED_KEPT = "  base::RepeatingClosure on_blocked_;\n"
AGENT_FILTER_KEPT = """  filter_for_last_created_document_ = filter->AsWeakPtr();
"""
AGENT_WATCHES_FILTER = """  blocked_sent_ = 0;
  filter->set_on_blocked(base::BindRepeating(
      &SubresourceFilterAgent::OnBlocked, weak_ptr_factory_.GetWeakPtr()));
"""
AGENT_SENDS_ALL = """  const auto& statistics =
      filter_for_last_created_document_->filter().statistics();
  SendDocumentLoadStatistics(statistics);
}
"""
AGENT_SENDS_REST = """  blocked_timer_.Stop();
  const auto& statistics =
      filter_for_last_created_document_->filter().statistics();
  mojom::DocumentLoadStatisticsPtr rest = statistics.Clone();
  rest->num_loads_disallowed -= blocked_sent_;
  blocked_sent_ = statistics.num_loads_disallowed;
  SendDocumentLoadStatistics(*rest);
}

void SubresourceFilterAgent::OnBlocked() {
  if (!blocked_timer_.IsRunning()) {
    blocked_timer_.Start(FROM_HERE, base::Milliseconds(400), this,
                         &SubresourceFilterAgent::SendBlocked);
  }
}

void SubresourceFilterAgent::SendBlocked() {
  if (!filter_for_last_created_document_) {
    return;
  }
  const int32_t all = filter_for_last_created_document_->filter()
                          .statistics()
                          .num_loads_disallowed;
  mojom::DocumentLoadStatistics blocked;
  blocked.num_loads_disallowed = all - blocked_sent_;
  blocked_sent_ = all;
  if (blocked.num_loads_disallowed > 0) {
    SendDocumentLoadStatistics(blocked);
  }
}
"""
AGENT_HOST = "  mojom::SubresourceFilterHost* GetSubresourceFilterHost();\n"
AGENT_BLOCKED_DECLARED = """  void OnBlocked();
  void SendBlocked();

"""
AGENT_BLOCKED_FIELDS_BEFORE = """  base::WeakPtr<WebDocumentSubresourceFilterImpl>
      filter_for_last_created_document_;
"""
AGENT_BLOCKED_FIELDS = """  base::OneShotTimer blocked_timer_;
  int32_t blocked_sent_ = 0;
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

BLOCK_ELEMENT = ("IDC_KITE_BLOCK_ELEMENT", 40957)

PAGES = [
    ("IDC_KITE_WORKSPACES", 40950),
    ("IDC_KITE_SCRATCHPAD", 40951),
    ("IDC_KITE_SHIELD", 40952),
    ("IDC_KITE_VPN", 40953),
    ("IDC_KITE_SYNC", 40954),
]

BLINK = "third_party/blink/renderer"

BLINK_FILES = {
    "kite_farbling.cc": f"{BLINK}/platform/kite",
    "kite_farbling.h": f"{BLINK}/platform/kite",
    "kite_farbling_seed.cc": f"{BLINK}/core/frame",
    "kite_farbling_seed.h": f"{BLINK}/core/frame",
}

FARBLING_INCLUDES = (
    '#include "third_party/blink/renderer/core/frame/kite_farbling_seed.h"\n'
    '#include "third_party/blink/renderer/platform/kite/kite_farbling.h"\n'
)

CANVAS_READ = """      DCHECK(!bounds.intersect(SkIRect::MakeXYWH(sx, sy, sw, sh)));
    }
"""

KITE_CANVAS_READ = """    if (read_pixels_successful) {
      KiteFarbling::ChangePixels(KiteFarblingSeed(GetTopExecutionContext()),
                                 image_data_pixmap);
    }
"""

CANVAS_SNAPSHOT = """  scoped_refptr<StaticBitmapImage> image_bitmap = Snapshot(source_buffer);
  if (image_bitmap) {
    std::unique_ptr<ImageDataBuffer> data_buffer =
"""

KITE_CANVAS_SNAPSHOT = """  scoped_refptr<StaticBitmapImage> image_bitmap =
      KiteFarbling::ChangedCopy(KiteFarblingSeed(GetExecutionContext()),
                                Snapshot(source_buffer));
  if (image_bitmap) {
    std::unique_ptr<ImageDataBuffer> data_buffer =
"""

BLOB_IMAGE = "  image_ = image->MakeUnaccelerated();\n"

KITE_BLOB_IMAGE = """  image_ = KiteFarbling::ChangedCopy(KiteFarblingSeed(context), image)
               ->MakeUnaccelerated();
"""

WEBGL_READ = """    ContextGL()->ReadPixels(x, y, width, height, format, type, data);
  }
"""

KITE_WEBGL_READ = """  if (format == GL_RGBA && type == GL_UNSIGNED_BYTE && width > 0 &&
      height > 0) {
    KiteFarbling::ChangePixels(
        KiteFarblingSeed(Host()->GetTopExecutionContext()),
        SkPixmap(SkImageInfo::Make(width, height, kRGBA_8888_SkColorType,
                                   kUnpremul_SkAlphaType),
                 data, static_cast<size_t>(width) * 4));
  }
"""

AUDIO_RENDERED = """  CHECK(rendered_buffer);
  // Keep the target queued"""

KITE_AUDIO_RENDERED = """  CHECK(rendered_buffer);
  if (const uint64_t seed = KiteFarblingSeed(GetExecutionContext())) {
    for (unsigned i = 0; i < rendered_buffer->numberOfChannels(); ++i) {
      KiteFarbling::ChangeSamples(
          seed, rendered_buffer->getChannelData(i).Get()->AsSpan());
    }
  }
  // Keep the target queued"""

HELPERS_GN = """_suffix = ""
if (target_os == "win") {
  _suffix = ".exe"
}

copy("helpers") {
  sources = [
    "bin/${target_os}-${target_cpu}/kite-sync$_suffix",
    "bin/${target_os}-${target_cpu}/kite-update$_suffix",
    "bin/${target_os}-${target_cpu}/kite-vpn$_suffix",
  ]
  outputs = [ "$root_out_dir/{{source_file_part}}" ]
}
"""

HELPERS = {"sync-helper": "kite-sync", "update-helper": "kite-update", "vpn-helper": "kite-vpn"}

HELPER_SYSTEMS = {
    "linux-x64": "",
    "linux-arm64": "",
    "win-x64": ".exe",
    "win-arm64": ".exe",
    "mac-x64": "",
    "mac-arm64": "",
}

ANDROID_HELPERS_GN = """copy("helpers") {
  sources = [
    "bin/android-${target_cpu}/libkitesync.so",
    "bin/android-${target_cpu}/libkiteupdate.so",
    "bin/android-${target_cpu}/libkitevpn.so",
  ]
  outputs = [ "$root_out_dir/{{source_file_part}}" ]
}
"""

ANDROID_HELPERS = {"sync-helper": "libkitesync.so", "update-helper": "libkiteupdate.so", "vpn-helper": "libkitevpn.so"}

ANDROID_PROCESSORS = ("arm64", "x64")

CRASH_HELPER = """      loadable_modules += [ "$root_out_dir/libcrashpad_handler_trampoline.so" ]
"""

ANDROID_PACKED_HELPERS = """      deps += [ "//chrome/browser/kite/helpers" ]
      loadable_modules += [
        "$root_out_dir/libkitesync.so",
        "$root_out_dir/libkiteupdate.so",
        "$root_out_dir/libkitevpn.so",
      ]
"""

WIFI_PERMISSION = """    <uses-permission-sdk-23 android:name="android.permission.ACCESS_WIFI_STATE" />
"""

LISTEN_PERMISSION = """    <uses-permission android:name="android.permission.CHANGE_WIFI_MULTICAST_STATE" />
"""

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

CALL_RULES = """  for (const base::Value& entry :
       pref_service->GetList(prefs::kWebRTCIPHandlingUrl)) {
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

MENU_PARTS = {
    "start": "  int new_tab_string_id = IDS_NEW_TAB;\n",
    "profile": """  AddSeparator(ui::NORMAL_SEPARATOR);

#if !BUILDFLAG(IS_CHROMEOS)
  sub_menus_.push_back(std::make_unique<ProfileSubMenuModel>(
""",
    "passwords": """  if (!browser_->GetProfile()->IsGuestSession()) {
    sub_menus_.push_back(
        std::make_unique<PasswordsAndAutofillSubMenuModel>(this));
""",
    "history": """  if (!browser_->GetProfile()->IsOffTheRecord()) {
    auto recent_tabs_sub_menu =
""",
    "downloads": """  AddItemWithStringIdAndVectorIcon(
      this, IDC_SHOW_DOWNLOADS, IDS_SHOW_DOWNLOADS,
""",
    "bookmarks": """  if (!browser_->GetProfile()->IsGuestSession()) {
    bookmark_sub_menu_model_ =
""",
    "groups": """  if (browser_->GetProfile()->IsRegularProfile()) {
    auto saved_tab_groups_model = std::make_unique<ui::SimpleMenuModel>(this);
""",
}
MENU_BEFORE_PROFILE = "  kite::AddSpaceItems(this, sub_menus_, browser_);\n\n"
MENU_VIEW_ITEMS = "  kite::AddViewItems(this);\n  AddSeparator(ui::NORMAL_SEPARATOR);\n\n"
MENU_ABOUT = """  AddItemWithStringIdAndVectorIcon(this, IDC_ABOUT, IDS_ABOUT,
                                   features::IsRoundedIconsEnabled()
                                       ? vector_icons::kInfoIcon
                                       : vector_icons::kInfoRefreshOldIcon);
#endif
#endif
"""
MENU_TOOLS = "void ToolsMenuModel::Build(BrowserWindowInterface* browser) {\n"
MENU_TOOLS_DROPPED = "  if (auto* controller = tabs::VerticalTabStripStateController::From(browser)) {\n    if (controller->ShouldDisplayVerticalTabs()) {\n"
MENU_TOOLS_KEPT = "  AddSeparator(ui::NORMAL_SEPARATOR);\n\n  AddItemWithStringIdAndVectorIcon(\n      this, IDC_SHOW_READING_MODE,"
MENU_BUILT = "  uma_action_recorded_ = false;\n}\n\nvoid AppMenuModel::CreateCutCopyPasteMenu() {\n"
MENU_ENABLED = "    default:\n      return chrome::IsCommandEnabled(browser_, command_id);\n"
MENU_RUN = "    default:\n      chrome::ExecuteCommand(browser_, command_id);\n      break;\n"


def read(path):
    if not path.is_file():
        raise FeatureError(f"missing {path}")
    return textfiles.read(path)


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    textfiles.write(path, text)


def replace_once(path, old, new):
    text = read(path)
    if new in text and (old in new or old not in text):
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
    if f'#include "{header}"\n' in read(path):
        return
    replace_once(path, line, f'{line}#include "{header}"\n')


def copy_native_files(src, kite, wanted=None):
    for name, folder in NATIVE_FILES.items():
        if wanted and name.rsplit(".", 1)[0] not in wanted:
            continue
        target = src / folder / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(kite / "engine/kite/native" / name, target)


def shield_rules(kite):
    details = json.loads(read(kite / "engine/shield/rules.json"))
    data = gzip.decompress((kite / "engine/shield/rules.bin.gz").read_bytes())
    if hashlib.sha256(data).hexdigest() != details["sha256"]:
        raise FeatureError("engine/shield/rules.bin.gz does not match rules.json; run node tools/shield-rules.mjs")
    return details, data


def add_shield(src, kite, android=False):
    details, data = shield_rules(kite)
    folder = src / "chrome/browser/resources/kite_shield"
    write(folder / "BUILD.gn", SHIELD_BUILD_GN)
    write(folder / "kite_shield_resources.grd", SHIELD_GRD)
    (folder / "rules.bin").write_bytes(data)
    for name in PAGE_FILES:
        shutil.copyfile(kite / "engine/shield" / name, folder / name)
    entry = '  # END "everything else" section.' if android else KITE_RESOURCE_ID
    reserved = src / "tools/gritsettings/resource_ids.spec"
    if SHIELD_RESOURCE_ID not in read(reserved):
        replace_once(reserved, entry, SHIELD_RESOURCE_ID + entry)
    paks = src / "chrome/chrome_paks.gni"
    pak = (
        '      "$root_gen_dir/chrome/common_resources.pak",\n'
        if android
        else '        "$root_gen_dir/chrome/kite_webui_resources.pak",\n'
    )
    target = '      "//chrome/browser/resources",\n' if android else '      "//chrome/browser/resources/kite:resources",\n'
    replace_once(paks, pak, pak + '        "$root_gen_dir/chrome/kite_shield_resources.pak",\n')
    replace_once(paks, target, target + '      "//chrome/browser/resources/kite_shield:resources",\n')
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
        '    "kite_blocked_count.cc",\n'
        '    "kite_blocked_count.h",\n'
        '    "kite_page_activation_throttle.cc",\n'
        '    "kite_page_activation_throttle.h",\n',
    )
    replace_once(
        component / "BUILD.gn",
        '    "//components/ukm",\n    "//content/public/browser",\n    "//content/public/common",\n    "//ipc",\n',
        '    "//components/ukm",\n    "//components/user_prefs",\n    "//content/public/browser",\n    "//content/public/common",\n    "//ipc",\n',
    )
    manager = component / "content_subresource_filter_throttle_manager.cc"
    add_include(
        manager,
        "components/subresource_filter/content/browser/content_subresource_filter_web_contents_helper.h",
        "components/subresource_filter/content/browser/kite_page_activation_throttle.h",
    )
    replace_once(manager, SAFE_BROWSING_THROTTLE, KITE_THROTTLE)
    add_include(
        manager,
        "components/subresource_filter/content/browser/content_subresource_filter_web_contents_helper.h",
        "components/subresource_filter/content/browser/kite_blocked_count.h",
    )
    replace_once(manager, LOADS_COUNTED, LOADS_COUNTED + BLOCKED_COUNTED)
    add_page_shield(src)
    return details["rules"]


def add_page_shield(src):
    agent = src / "components/subresource_filter/content/renderer/subresource_filter_agent"
    replace_once(agent.with_suffix(".h"), AGENT_INITIALIZE, AGENT_INITIALIZE + AGENT_IS_FILTERING_DECLARED)
    replace_once(agent.with_suffix(".cc"), AGENT_CONSTRUCT_FILTER, AGENT_IS_FILTERING + AGENT_CONSTRUCT_FILTER)
    add_live_blocked_count(agent)
    client = src / "chrome/renderer/chrome_content_renderer_client.cc"
    add_include(client, "chrome/renderer/google_accounts_private_api_extension.h", "chrome/renderer/kite/page_shield.h")
    replace_once(client, AGENT_CREATED, AGENT_CREATED + "    new kite::PageShield(render_frame);\n")
    build = src / "chrome/renderer/BUILD.gn"
    entry = '    "chrome_content_renderer_client.cc",\n'
    replace_once(
        build,
        entry,
        entry
        + '    "kite/page_rules.cc",\n    "kite/page_rules.h",\n'
        + '    "kite/page_shield.cc",\n    "kite/page_shield.h",\n',
    )
    dependency = '    "//components/subresource_filter/content/renderer",\n'
    replace_once(build, dependency, '    "//chrome/browser/resources/kite_shield:resources",\n' + dependency)


def add_live_blocked_count(agent):
    header, source = agent.with_suffix(".h"), agent.with_suffix(".cc")
    document = agent.with_name("web_document_subresource_filter_impl")
    replace_once(document.with_suffix(".cc"), FILTER_REPORTS, FILTER_REPORTS + EVERY_BLOCK_REPORTED)
    replace_once(document.with_suffix(".h"), FILTER_POINTER, ON_BLOCKED_SET + FILTER_POINTER)
    replace_once(document.with_suffix(".h"), FILTER_FIRST_BLOCK, ON_BLOCKED_KEPT + FILTER_FIRST_BLOCK)
    add_include(header, "base/memory/weak_ptr.h", "base/timer/timer.h")
    replace_once(header, AGENT_HOST, AGENT_BLOCKED_DECLARED + AGENT_HOST)
    replace_once(header, AGENT_BLOCKED_FIELDS_BEFORE, AGENT_BLOCKED_FIELDS_BEFORE + AGENT_BLOCKED_FIELDS)
    add_include(source, "base/functional/bind.h", "base/location.h")
    replace_once(source, AGENT_FILTER_KEPT, AGENT_FILTER_KEPT + AGENT_WATCHES_FILTER)
    replace_once(source, AGENT_SENDS_ALL, AGENT_SENDS_REST)


def name_profile_settings(src):
    head = """    <message name="IDS_SETTINGS_PEOPLE" desc="Name of the settings page which manages the user's relationship to Google.">\n"""
    replace_once(
        src / "chrome/app/settings_strings.grdp",
        head + "      You and Google\n",
        head + "      Profile\n",
    )


def save_downloads_without_asking(src):
    replace_once(
        src / "chrome/browser/download/download_prefs.cc",
        "      prefs::kPromptForDownload,\n      true,\n",
        "      prefs::kPromptForDownload,\n      false,\n",
    )


def add_search_engines(src, kite):
    engines = json.loads(read(kite / "engine/initial_preferences.json"))["search_provider_overrides"]
    lines = ["base::ListValue KiteSearchEngines() {", "  base::ListValue engines;"]
    for engine in engines:
        lines.append("  engines.Append(base::DictValue()")
        lines += [f"                     .Set({json.dumps(key)}, {json.dumps(value)})" for key, value in engine.items()]
        lines[-1] += ");"
    lines += ["  return engines;", "}", "", ""]
    folder = src / "components/search_engines"
    data = folder / "template_url_prepopulate_data.cc"
    replace_once(data, "}  // namespace\n\n// Global functions", "\n".join(lines) + "}  // namespace\n\n// Global functions")
    replace_once(data, "RegisterListPref(prefs::kSearchProviderOverrides);", "RegisterListPref(prefs::kSearchProviderOverrides,\n                             KiteSearchEngines());")
    replace_once(
        folder / "search_engines_switches.cc",
        "BASE_FEATURE(kIgnoreSearchProviderOverrides, base::FEATURE_ENABLED_BY_DEFAULT);",
        "BASE_FEATURE(kIgnoreSearchProviderOverrides, base::FEATURE_DISABLED_BY_DEFAULT);",
    )


def remove_other_first_page(src):
    path = src / "chrome/browser/chrome_browser_main.cc"
    text = read(path)
    line = '      browser_creator_->AddFirstRunTabs({GURL("chrome://ungoogled-first-run")});\n'
    if line in text:
        write(path, text.replace(line, ""))


def use_kite_icon(src, kite):
    for name in ("product.icon", "product_refresh.icon"):
        shutil.copyfile(kite / "engine/kite" / name, src / "components/vector_icons/chromium" / name)
    address_bar = sorted((src / "components/omnibox/browser/vector_icons").glob("*product*.icon"))
    if not address_bar:
        raise FeatureError("the address bar has no product icon to replace")
    for path in address_bar:
        shutil.copyfile(kite / "engine/kite/product_refresh.icon", path)
    drawings = {
        "chrome/app/theme/chromium/product_logo.svg": "app-icon.svg",
        "chrome/app/theme/chromium/product_logo_animation.svg": "app-icon.svg",
        "ui/webui/resources/images/chrome_logo_dark.svg": "kite-mark-dark.svg",
    }
    for name, drawing in drawings.items():
        if (src / name).is_file():
            shutil.copyfile(kite / "assets/art" / drawing, src / name)


def add_first_start(src, kite):
    preferences = read(kite / "engine/initial_preferences.json").strip()
    json.loads(preferences)
    if ')kite"' in preferences:
        raise FeatureError("initial_preferences.json cannot be embedded")
    write(src / "chrome/browser/first_run/kite_first_start.h", FIRST_START_HEADER.format(preferences=preferences))
    path = src / "chrome/browser/first_run/first_run.cc"
    add_include(path, "chrome/browser/first_run/first_run_internal.h", "chrome/browser/first_run/kite_first_start.h")
    replace_once(path, LOAD_FIRST_START, KITE_LOAD_FIRST_START)


def add_android_element_blocker(src):
    folder = src / "chrome/browser/subresource_filter"
    factory = folder / "chrome_content_subresource_filter_web_contents_helper_factory.cc"
    add_include(factory, "chrome/browser/browser_process.h", "chrome/browser/kite/element_blocker.h")
    replace_once(
        factory,
        "    content::WebContents* web_contents) {\n  subresource_filter::RulesetService* ruleset_service =\n",
        "    content::WebContents* web_contents) {\n  kite::ElementBlocker::CreateForWebContents(web_contents);\n"
        "  subresource_filter::RulesetService* ruleset_service =\n",
    )
    first = '    "chrome_content_subresource_filter_web_contents_helper_factory.cc",\n'
    replace_once(
        folder / "BUILD.gn",
        first,
        first
        + '    "//chrome/browser/kite/element_blocker.cc",\n    "//chrome/browser/kite/element_blocker.h",\n'
        + '    "//chrome/browser/kite/screenshot_tool.cc",\n    "//chrome/browser/kite/screenshot_tool.h",\n',
    )
    add_after(
        folder / "BUILD.gn",
        'source_set("subresource_filter") {\n',
        "  deps = [\n",
        '    "//chrome/browser/resources/kite_shield:resources",\n'
        '    "//chrome/common",\n'
        '    "//components/download/public/common:public",\n'
        '    "//components/prefs",\n'
        '    "//components/viz/common",\n'
        '    "//ui/base",\n'
        '    "//ui/base/clipboard",\n'
        '    "//ui/gfx/geometry",\n',
    )


def add_site_identity(src):
    folder = src / "chrome/browser/subresource_filter"
    factory = folder / "chrome_content_subresource_filter_web_contents_helper_factory.cc"
    add_include(factory, "chrome/browser/browser_process.h", "chrome/browser/kite/site_identity.h")
    add_include(factory, "chrome/browser/kite/site_identity.h", "chrome/browser/kite/element_blocker.h")
    replace_once(
        factory,
        "    content::WebContents* web_contents) {\n  subresource_filter::RulesetService* ruleset_service =\n",
        "    content::WebContents* web_contents) {\n  kite::SiteIdentity::CreateForWebContents(web_contents);\n"
        "  kite::ElementBlocker::CreateForWebContents(web_contents);\n"
        "  subresource_filter::RulesetService* ruleset_service =\n",
    )
    replace_once(
        folder / "BUILD.gn",
        '    "chrome_content_subresource_filter_web_contents_helper_factory.cc",\n',
        '    "chrome_content_subresource_filter_web_contents_helper_factory.cc",\n'
        '    "//chrome/browser/kite/element_blocker.cc",\n'
        '    "//chrome/browser/kite/element_blocker.h",\n'
        '    "//chrome/browser/kite/screenshot_tool.cc",\n'
        '    "//chrome/browser/kite/screenshot_tool.h",\n'
        '    "//chrome/browser/kite/site_identity.cc",\n'
        '    "//chrome/browser/kite/site_identity.h",\n',
    )
    add_after(
        folder / "BUILD.gn",
        'source_set("subresource_filter") {\n',
        "  deps = [\n",
        '    "//chrome/browser/resources/kite_shield:resources",\n'
        '    "//chrome/common",\n'
        '    "//components/download/public/common:public",\n'
        '    "//components/prefs",\n'
        '    "//components/viz/common",\n'
        '    "//ui/base",\n'
        '    "//ui/base/clipboard",\n'
        '    "//ui/gfx/geometry",\n',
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


def add_farbling_includes(path, header):
    text = read(path)
    if FARBLING_INCLUDES in text:
        return
    first = f'#include "{header}"\n'
    at = text.find('#include "third_party/blink/renderer/', text.index(first) + len(first))
    write(path, text[:at] + FARBLING_INCLUDES + text[at:])


def edit_blink(src, name, edits):
    path = src / BLINK / name
    for old, new in edits:
        replace_once(path, old, new)
    add_farbling_includes(path, f"{BLINK}/{name[:-3]}.h")


def masked_webgl_name(constant, value):
    start = (
        f"    case WebGLDebugRendererInfo::{constant}:\n"
        "      if (ExtensionEnabled(kWebGLDebugRendererInfoName)) {\n"
    )
    return start, (
        start
        + "        if (KiteFarblingSeed(ExecutionContext::From(script_state))) {\n"
        + f'          return WebGLAny(script_state, String("{value}"));\n'
        + "        }\n"
    )


def add_farbling(src, kite):
    for name, folder in BLINK_FILES.items():
        target = src / folder / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(kite / "engine/kite/blink" / name, target)
    line = '    "graphics/static_bitmap_image.cc",\n'
    replace_once(src / BLINK / "platform/BUILD.gn", line, line + '    "kite/kite_farbling.cc",\n    "kite/kite_farbling.h",\n')
    line = '  "navigator_concurrent_hardware.cc",\n'
    replace_once(src / BLINK / "core/frame/build.gni", line, '  "kite_farbling_seed.cc",\n  "kite_farbling_seed.h",\n' + line)
    edit_blink(src, "modules/canvas/canvas2d/base_rendering_context_2d.cc", [(CANVAS_READ, CANVAS_READ + KITE_CANVAS_READ)])
    edit_blink(src, "core/html/canvas/html_canvas_element.cc", [(CANVAS_SNAPSHOT, KITE_CANVAS_SNAPSHOT)])
    edit_blink(src, "core/html/canvas/canvas_async_blob_creator.cc", [(BLOB_IMAGE, KITE_BLOB_IMAGE)])
    edit_blink(
        src,
        "modules/webgl/webgl_rendering_context_base.cc",
        [
            (WEBGL_READ, WEBGL_READ + KITE_WEBGL_READ),
            masked_webgl_name("kUnmaskedRendererWebgl", "WebKit WebGL"),
            masked_webgl_name("kUnmaskedVendorWebgl", "WebKit"),
        ],
    )
    edit_blink(src, "modules/webaudio/offline_audio_context.cc", [(AUDIO_RENDERED, KITE_AUDIO_RENDERED)])
    edit_blink(
        src,
        "modules/webaudio/analyser_node.cc",
        [
            (
                "                                             context()->currentTime());\n}\n\nvoid AnalyserNode::getByteFrequencyData",
                "                                             context()->currentTime());\n"
                "  KiteFarbling::ChangeSamples(KiteFarblingSeed(GetExecutionContext()),\n"
                "                              array->AsSpan());\n}\n\nvoid AnalyserNode::getByteFrequencyData",
            ),
            (
                "  GetAnalyserHandler().GetFloatTimeDomainData(array.Get());\n",
                "  GetAnalyserHandler().GetFloatTimeDomainData(array.Get());\n"
                "  KiteFarbling::ChangeSamples(KiteFarblingSeed(GetExecutionContext()),\n"
                "                              array->AsSpan());\n",
            ),
        ],
    )
    processors = src / BLINK / "core/frame/navigator_concurrent_hardware.cc"
    add_include(processors, "third_party/blink/renderer/core/frame/navigator_concurrent_hardware.h", "third_party/blink/renderer/platform/kite/kite_farbling.h")
    replace_once(
        processors,
        "  return static_cast<unsigned>(base::SysInfo::NumberOfProcessors());\n",
        "  return KiteFarbling::Processors(\n"
        "      static_cast<unsigned>(base::SysInfo::NumberOfProcessors()));\n",
    )
    client = src / "chrome/browser/chrome_content_browser_client.cc"
    add_include(client, "chrome/browser/browser_process.h", "chrome/browser/kite/farbling_key.h")
    started = (
        "        content::RenderProcessHost::FromID(child_process_id);\n    if (process) {\n"
        "      for (auto& part : extra_parts_) {\n"
    )
    replace_once(
        client,
        started,
        "        content::RenderProcessHost::FromID(child_process_id);\n    if (process) {\n"
        "      kite::AddFarblingSwitches(\n"
        "          Profile::FromBrowserContext(process->GetBrowserContext()),\n"
        "          command_line);\n"
        "      for (auto& part : extra_parts_) {\n",
    )


def add_link_cleaning(src, android=False):
    browser = src / "chrome/browser"
    replace_once(
        browser / "BUILD.gn",
        '    "chrome_content_browser_client.cc",\n',
        '    "chrome_content_browser_client.cc",\n'
        '    "//chrome/browser/kite/farbling_key.cc",\n    "//chrome/browser/kite/farbling_key.h",\n'
        '    "//chrome/browser/kite/link_cleaner.cc",\n    "//chrome/browser/kite/link_cleaner.h",\n',
    )
    client = browser / "chrome_content_browser_client.cc"
    add_include(client, "chrome/browser/kite/farbling_key.h", "chrome/browser/kite/link_cleaner.h")
    add_after(
        client,
        "ChromeContentBrowserClient::CreateURLLoaderThrottles(\n",
        "      static_cast<ChromeNavigationUIData*>(navigation_ui_data);\n",
        "\n  if (auto link_cleaner = kite::LinkCleaner::MaybeCreate(profile, request)) {\n"
        "    result.push_back(std::move(link_cleaner));\n  }\n",
    )
    if android:
        return
    menu = browser / "renderer_context_menu/render_view_context_menu.cc"
    add_include(menu, "chrome/browser/browser_process.h", "chrome/browser/kite/link_cleaner.h")
    replace_once(
        menu,
        "  scw.WriteText(FormatURLForClipboard(url));\n",
        "  scw.WriteText(FormatURLForClipboard(\n"
        "      id == IDC_CONTENT_CONTEXT_COPYLINKLOCATION\n"
        "          ? kite::CleanLinkFor(Profile::FromBrowserContext(browser_context_),\n"
        "                               url)\n"
        "          : url));\n",
    )


def copy_helper(built, target):
    if not built.is_file():
        raise FeatureError(f"missing {built}; run npm run helpers:build")
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(built, target)
    target.chmod(0o755)


def add_android_helpers(src, kite):
    folder = src / "chrome/browser/kite/helpers"
    write(folder / "BUILD.gn", ANDROID_HELPERS_GN)
    for source, name in ANDROID_HELPERS.items():
        for processor in ANDROID_PROCESSORS:
            system = f"android-{processor}"
            copy_helper(kite / source / "dist" / system / name, folder / "bin" / system / name)
    package = src / "chrome/android/chrome_public_apk_tmpl.gni"
    replace_once(package, CRASH_HELPER, CRASH_HELPER + ANDROID_PACKED_HELPERS)
    manifest = src / "chrome/android/java/AndroidManifest.xml"
    replace_once(manifest, WIFI_PERMISSION, WIFI_PERMISSION + LISTEN_PERMISSION)


def add_helpers(src, kite):
    folder = src / "chrome/browser/kite/helpers"
    write(folder / "BUILD.gn", HELPERS_GN)
    for source, name in HELPERS.items():
        for system, suffix in HELPER_SYSTEMS.items():
            file = name + suffix
            copy_helper(kite / source / "dist" / system / file, folder / "bin" / system / file)
    chrome = src / "chrome/BUILD.gn"
    target = '"//chrome/browser/kite/helpers"'
    if target not in read(chrome):
        add_after(chrome, '  executable("chrome_initial") {\n', "    data_deps = []\n", f"    data_deps += [ {target} ]\n")
    replace_once(
        chrome,
        '      "$root_out_dir/chrome_crashpad_handler",\n      "$root_out_dir/web_app_shortcut_copier",\n',
        '      "$root_out_dir/chrome_crashpad_handler",\n      "$root_out_dir/kite-sync",\n'
        '      "$root_out_dir/kite-update",\n'
        '      "$root_out_dir/kite-vpn",\n      "$root_out_dir/web_app_shortcut_copier",\n',
    )
    replace_once(
        chrome,
        '      "//chrome/app_shim:app_mode_loader",\n      "//chrome/browser/web_applications/os_integration/mac:web_app_shortcut_copier",\n',
        f'      "//chrome/app_shim:app_mode_loader",\n      {target},\n      "//chrome/browser/web_applications/os_integration/mac:web_app_shortcut_copier",\n',
    )
    names = [f"{name}.exe" for name in HELPERS.values()]
    line = "icudtl.dat: %(VersionDir)s\\\n"
    replace_once(
        src / "chrome/installer/mini_installer/chrome.release",
        line,
        line + "".join(f"{name}: %(VersionDir)s\\\n" for name in names),
    )
    marker = "  # Installer files (official build only):\n"
    replace_once(
        src / "chrome/tools/build/win/FILES.cfg",
        marker,
        "".join(f"  {{\n    'filename': '{name}',\n    'buildtype': ['official'],\n    'filegroup': ['default'],\n  }},\n" for name in names) + marker,
    )


def add_sync(src):
    main = src / "chrome/browser/chrome_browser_main.cc"
    add_include(main, "chrome/browser/browser_process.h", "chrome/browser/kite/sync_service.h")
    replace_once(main, PROFILE_READY, PROFILE_READY + "  kite::SyncService::For(profile);\n")
    prefs = src / "chrome/browser/prefs/browser_prefs.cc"
    add_include(prefs, "chrome/browser/browser_process_impl.h", "chrome/browser/kite/sync_service.h")
    line = '  registry->RegisterDictionaryPref("kite.workspaces");\n'
    replace_once(prefs, line, line + "  kite::SyncService::RegisterPrefs(registry);\n")


def add_importing(src):
    folder = src / "chrome/browser/importer"
    line = '    "importer_list.h",\n'
    replace_once(folder / "BUILD.gn", line, line + '    "kite_browser_profiles.h",\n')
    line = '    "importer_uma.cc",\n'
    replace_once(folder / "BUILD.gn", line, line + '    "kite_browser_profiles.cc",\n')
    line = '      "importer/importer_creator.h",\n'
    replace_once(
        src / "chrome/utility/BUILD.gn",
        line,
        line + '      "importer/kite_chromium_importer.cc",\n      "importer/kite_chromium_importer.h",\n',
    )
    line = "  TYPE_BOOKMARKS_FILE = 5,  // Identifies a 'bookmarks.html' file.\n"
    types = src / "components/user_data_importer/common/importer_type.h"
    replace_once(types, line, line + "  TYPE_CHROMIUM = 7,\n")
    limits = src / "chrome/common/importer/profile_import_process_param_traits_macros.h"
    for last in ("TYPE_EDGE", "TYPE_BOOKMARKS_FILE"):
        start = (
            "IPC_ENUM_TRAITS_MIN_MAX_VALUE(user_data_importer::ImporterType,\n"
            "                              user_data_importer::TYPE_UNKNOWN,\n"
            "                              user_data_importer::"
        )
        text = read(limits)
        write(limits, text.replace(f"{start}{last})", f"{start}TYPE_CHROMIUM)"))
    if read(limits).count("user_data_importer::TYPE_CHROMIUM)") != 2:
        raise FeatureError("the importer types could not be extended")
    line = "    case user_data_importer::TYPE_BOOKMARKS_FILE:\n"
    replace_once(folder / "importer_uma.cc", line, "    case user_data_importer::TYPE_CHROMIUM:\n      break;\n" + line)
    creator = src / "chrome/utility/importer/importer_creator.cc"
    add_include(creator, "chrome/utility/importer/firefox_importer.h", "chrome/utility/importer/kite_chromium_importer.h")
    replace_once(creator, line, "    case user_data_importer::TYPE_CHROMIUM:\n      return new KiteChromiumImporter();\n" + line)
    found = folder / "importer_list.cc"
    add_include(found, "chrome/browser/importer/importer_list.h", "chrome/browser/importer/kite_browser_profiles.h")
    line = "  std::vector<user_data_importer::SourceProfile> profiles;\n"
    replace_once(found, line, line + "  kite::DetectChromiumBrowsers(&profiles);\n")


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


def add_vpn(src):
    add_vpn_route(src)
    browser = src / "chrome/browser"
    calls = browser / "renderer_preferences_util.cc"
    add_include(calls, "chrome/browser/browser_process.h", "chrome/browser/kite/vpn_route.h")
    replace_once(calls, CALL_SETTINGS, KITE_CALL_SETTINGS + CALL_SETTINGS)
    forget_old_call_rules(src)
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
    commands = [*PAGES, BLOCK_ELEMENT]
    for name, number in commands:
        if name not in text and str(number) in text:
            raise FeatureError(f"command id {number} is already used")
    lines = "".join(f"#define {name} {number}\n" for name, number in commands)
    replace_once(ids, "\n// Spell-check\n", "\n" + lines + "\n// Spell-check\n")
    arrange_menu(src / "chrome/browser/ui/toolbar/app_menu_model.cc")
    controller = src / "chrome/browser/ui/browser_command_controller.cc"
    add_include(controller, "chrome/browser/ui/browser_command_controller.h", "chrome/browser/kite/kite_panel.h")
    cases = "".join(f"    case {name}:\n" for name, _ in PAGES)
    replace_once(
        controller,
        "    case IDC_SHOW_DOWNLOADS:\n",
        cases + "      kite::RunPanelCommand(browser_, id);\n      break;\n    case IDC_SHOW_DOWNLOADS:\n",
    )
    downloads = "  command_updater_->UpdateCommandEnabled(IDC_SHOW_DOWNLOADS, true);\n"
    replace_once(controller, downloads, "  kite::EnablePanelCommands(command_updater_.get(), !guest_session);\n" + downloads)
    add_block_element(src)


PAGE_MENU = "chrome/browser/renderer_context_menu/render_view_context_menu.cc"

INSPECT_SHOWN = """  menu_model_.AddItemWithStringId(IDC_CONTENT_CONTEXT_INSPECTELEMENT,
                                  IDS_CONTENT_CONTEXT_INSPECTELEMENT);
}
"""

BLOCK_SHOWN = """  if (params_.media_type ==
          blink::mojom::ContextMenuDataMediaType::kNone &&
      params_.link_url.is_empty() && params_.selection_text.empty() &&
      !params_.is_editable) {
    menu_model_.AddItem(IDC_SHARING_HUB_SCREENSHOT, u"Take a screenshot");
  }
  if (kite::ElementBlocker::WorksOn(source_web_contents_)) {
    menu_model_.AddItem(IDC_KITE_BLOCK_ELEMENT, u"Block this element");
  }
"""

INSPECT_ENABLED = """    case IDC_CONTENT_CONTEXT_INSPECTELEMENT:
    case IDC_CONTENT_CONTEXT_INSPECTBACKGROUNDPAGE:
"""

BLOCK_ENABLED = """    case IDC_SHARING_HUB_SCREENSHOT:
      return true;

    case IDC_KITE_BLOCK_ELEMENT:
      return kite::ElementBlocker::WorksOn(source_web_contents_);

"""

INSPECT_RUN = """    case IDC_CONTENT_CONTEXT_INSPECTELEMENT:
      ExecInspectElement();
      break;
"""

BLOCK_RUN = """    case IDC_SHARING_HUB_SCREENSHOT:
      kite::ScreenshotTool::Start(source_web_contents_);
      break;

    case IDC_KITE_BLOCK_ELEMENT: {
      const gfx::Size size = source_web_contents_->GetContainerBounds().size();
      std::optional<gfx::PointF> place;
      if (!size.IsEmpty()) {
        place = gfx::PointF(static_cast<float>(params_.x) / size.width(),
                            static_cast<float>(params_.y) / size.height());
      }
      kite::ElementBlocker::Start(source_web_contents_, place);
      break;
    }

"""


def add_block_element(src):
    path = src / PAGE_MENU
    text = read(path)
    if "IDC_KITE_BLOCK_ELEMENT" in text:
        return
    counted = re.search(r"       // To add new items:\n(?:       //.*\n)+       \{kUmaMaxValueKey, (\d+)\}\}\);\n", text)
    if not counted:
        raise FeatureError(f"the list of counted menu items changed in {path}")
    number = int(counted[1])
    entry = (
        f"       {{IDC_KITE_BLOCK_ELEMENT, {number}}},\n"
        f"       {{IDC_SHARING_HUB_SCREENSHOT, {number + 1}}},\n"
        + counted[0].replace(f", {number}", f", {number + 2}")
    )
    text = text.replace(counted[0], entry, 1)
    for old, new in (
        (INSPECT_SHOWN, BLOCK_SHOWN + INSPECT_SHOWN),
        (INSPECT_ENABLED, BLOCK_ENABLED + INSPECT_ENABLED),
        (INSPECT_RUN, BLOCK_RUN + INSPECT_RUN),
    ):
        if text.count(old) != 1:
            raise FeatureError(f"the page menu changed in {path}: {old.strip()[:70]}")
        text = text.replace(old, new)
    write(path, text)
    add_include(path, "chrome/browser/browser_process.h", "chrome/browser/kite/element_blocker.h")
    add_include(path, "chrome/browser/kite/element_blocker.h", "chrome/browser/kite/screenshot_tool.h")


def arrange_menu(path):
    text = read(path)
    if "kite::DressMenu(this);" in text:
        return
    for part in (*MENU_PARTS.values(), MENU_ABOUT, MENU_TOOLS, MENU_TOOLS_DROPPED, MENU_TOOLS_KEPT, MENU_BUILT, MENU_ENABLED, MENU_RUN):
        if text.count(part) != 1:
            raise FeatureError(f"the app menu changed: {part.strip()[:80]}")
    places = [text.index(part) for part in MENU_PARTS.values()]
    if places != sorted(places):
        raise FeatureError("the app menu is in a different order")
    start, profile, passwords, history, downloads, bookmarks, groups = places
    text = (
        text[:profile]
        + MENU_BEFORE_PROFILE
        + "  AddSeparator(ui::NORMAL_SEPARATOR);\n\n"
        + MENU_VIEW_ITEMS
        + text[passwords:downloads]
        + text[bookmarks:groups]
        + text[downloads:bookmarks]
        + text[groups:]
    )
    text = text.replace(MENU_ABOUT, "  kite::AddHelpItems(this, sub_menus_, browser_);\n#endif\n#endif\n")
    text = text.replace(MENU_TOOLS, MENU_TOOLS + "  kite::AddToolItems(this);\n")
    text = text[: text.index(MENU_TOOLS_DROPPED)] + text[text.index(MENU_TOOLS_KEPT) :]
    text = text.replace(MENU_BUILT, "  kite::DressMenu(this);\n" + MENU_BUILT)
    text = text.replace(
        MENU_ENABLED,
        "    default:\n      return kite::IsMenuCommand(command_id) ||\n"
        "             chrome::IsCommandEnabled(browser_, command_id);\n",
    )
    text = text.replace(
        MENU_RUN,
        "    default:\n      if (!kite::RunPanelCommand(browser_, command_id)) {\n"
        "        chrome::ExecuteCommand(browser_, command_id);\n      }\n      break;\n",
    )
    first = '#include "chrome/browser/ui/toolbar/app_menu_model.h"\n'
    if text.count(first) != 1:
        raise FeatureError("the app menu does not start as expected")
    marker = '#include "base/'
    at = text.index(marker, text.index(first))
    text = text[:at] + '#include "chrome/browser/kite/kite_menu.h"\n#include "chrome/browser/kite/kite_panel.h"\n' + text[at:]
    write(path, text)


PROFILE_READY_TO_USE = """  if (!profile->GetPrefs()->HasPrefPath(prefs::kSupervisedUserId)) {
    profile->GetPrefs()->SetString(prefs::kSupervisedUserId,
                                   supervised_user_id);
  }
"""
PROFILE_PICKERS = {
    "chrome/browser/ui/browser_command_controller.cc": {
        "browser_": ("kAppMenuProfileSubMenuAddNewProfile", "kAppMenuProfileSubMenuManageProfiles"),
    },
    "chrome/browser/ui/views/profiles/profile_menu_view.cc": {
        "&browser()": ("kProfileMenuAddNewProfile", "kProfileMenuManageProfiles"),
    },
}


def add_profiles(src):
    profiles = src / "chrome/browser/profiles"
    manager = profiles / "profile_manager.cc"
    replace_once(
        manager,
        PROFILE_READY_TO_USE,
        PROFILE_READY_TO_USE + "#if !BUILDFLAG(IS_ANDROID)\n  kite::PrepareNewProfile(profile);\n#endif\n",
    )
    add_include(manager, "chrome/browser/buildflags.h", "chrome/browser/kite/new_profile.h")
    replace_once(
        profiles / "BUILD.gn",
        '      "delete_profile_helper.cc",\n',
        '      "delete_profile_helper.cc",\n      "//chrome/browser/kite/new_profile.cc",\n'
        '      "//chrome/browser/kite/new_profile.h",\n',
    )
    replace_once(
        profiles / "profiles_state.cc",
        "  registry->RegisterBooleanPref(prefs::kBrowserShowProfilePickerOnStartup,\n                                true);\n",
        "  registry->RegisterBooleanPref(prefs::kBrowserShowProfilePickerOnStartup,\n                                false);\n",
    )
    for path, pickers in PROFILE_PICKERS.items():
        for browser, (add, manage) in pickers.items():
            for entry, page in ((add, "profiles/new"), (manage, "profiles")):
                text = read(src / path)
                end = f"ProfilePicker::EntryPoint::{entry}));\n"
                if text.count(end) != 1:
                    if f'GURL("chrome://kite/settings#{page}")' in text:
                        continue
                    raise FeatureError(f"{path} opens the profile page in another way")
                stop = text.index(end) + len(end)
                start = text.rindex("ProfilePicker::Show(", 0, stop)
                text = text[:start] + f'ShowSingletonTab({browser}, GURL("chrome://kite/settings#{page}"));\n' + text[stop:]
                write(src / path, text)
    menu = src / "chrome/browser/ui/views/profiles/profile_menu_view.cc"
    add_include(menu, "chrome/browser/ui/profiles/profile_view_utils.h", "chrome/browser/ui/singleton_tabs.h")
    add_include(menu, "chrome/browser/ui/singleton_tabs.h", "url/gurl.h")
    add_include(src / "chrome/browser/ui/browser_command_controller.cc", "chrome/browser/ui/singleton_tabs.h", "url/gurl.h")


LEAK_LOOKUPS = "      prefs::kPasswordLeakDetectionEnabled, true,\n"


def stop_leak_lookups(src):
    path = src / "components/password_manager/core/browser/password_manager.cc"
    replace_once(path, LEAK_LOOKUPS, LEAK_LOOKUPS.replace("true", "false"))


ASK_TO_RESTORE = """    ShowBubbleImpl(browser, uma_opted_in_already, offer_uma_optin);
    return;
"""


RESTORE_NOTICE = "chrome/browser/ui/ui_features.cc"
RESTORE_NOTICE_ON = "BASE_FEATURE(kSessionRestoreInfobar, base::FEATURE_ENABLED_BY_DEFAULT);"
RESTORE_NOTICE_OFF = RESTORE_NOTICE_ON.replace("ENABLED", "DISABLED")

GEMINI = "chrome/common/chrome_features.cc"
GEMINI_ON = """BASE_FEATURE(kGlic,
#if BUILDFLAG(IS_MAC) || BUILDFLAG(IS_WIN) || BUILDFLAG(IS_CHROMEOS) || \\
    BUILDFLAG(IS_ANDROID)
             base::FEATURE_ENABLED_BY_DEFAULT
"""
GEMINI_OFF = GEMINI_ON.replace("ENABLED", "DISABLED")


def no_gemini(src):
    replace_once(src / GEMINI, GEMINI_ON, GEMINI_OFF)


def restore_after_crash(src):
    replace_once(src / RESTORE_NOTICE, RESTORE_NOTICE_ON, RESTORE_NOTICE_OFF)
    path = src / "chrome/browser/ui/views/session_crashed_bubble_view.cc"
    replace_once(path, ASK_TO_RESTORE, "    if (kite::RestoreAfterCrash(browser)) {\n      return;\n    }\n" + ASK_TO_RESTORE)
    add_include(path, "build/build_config.h", "chrome/browser/kite/crash_restore.h")
    startup = src / "chrome/browser/prefs/session_startup_pref.cc"
    replace_once(startup, "  if (features::kSetDefaultToContinueSession.Get()) {\n", "  if (true) {\n")


INSTALLED_FOLDER = """  base::FilePath install_path =
      GetCurrentInstallPathFromRegistry(system_install);
  if (!install_path.empty())
    return install_path;

  install_path = GetInstallationDirFromPrefs(prefs, system_install);
"""
CHOSEN_FOLDER = """  const base::FilePath chosen_path =
      base::CommandLine::ForCurrentProcess()->GetSwitchValuePath("kite-folder");
  if (!system_install && chosen_path.IsAbsolute() &&
      !chosen_path.ReferencesParent() &&
      chosen_path != chosen_path.DirName()) {
    return chosen_path;
  }

"""


def choose_install_folder(src):
    path = src / "chrome/installer/util/helper.cc"
    replace_once(path, INSTALLED_FOLDER, CHOSEN_FOLDER + INSTALLED_FOLDER)
    add_include(path, "base/check.h", "base/command_line.h")
    replace_once(src / "chrome/installer/setup/install_worker.cc", "                                         InstallUtil::GetPublisherName(), true);\n", '                                         L"Vane Labs", true);\n')


def register_prefs(src):
    add_include(
        src / "chrome/browser/prefs/browser_prefs.cc",
        "chrome/browser/browser_process_impl.h",
        "chrome/browser/kite/containers.h",
    )
    line = '  registry->RegisterDictionaryPref("kite.ui");\n'
    replace_once(
        src / "chrome/browser/prefs/browser_prefs.cc",
        line,
        line
        + '  registry->RegisterDictionaryPref("kite.blocked_days");\n'
        + '  registry->RegisterBooleanPref("kite.clean_links", true);\n'
        + '  registry->RegisterDictionaryPref("kite.fingerprinting_off_sites");\n'
        + '  registry->RegisterDictionaryPref("kite.hidden_parts");\n'
        + '  registry->RegisterBooleanPref("kite.fingerprinting_protection", true);\n'
        + '  registry->RegisterBooleanPref("kite.group_tabs", true);\n'
        + '  registry->RegisterBooleanPref("kite.hide_tab_sidebar", false);\n'
        + '  registry->RegisterBooleanPref("kite.restore_after_crash", true);\n'
        + '  registry->RegisterTimePref("kite.restored_after_crash_at", base::Time());\n'
        + '  registry->RegisterBooleanPref("kite.updates.install", true);\n'
        + '  registry->RegisterBooleanPref("kite.updates.news", true);\n'
        + '  registry->RegisterBooleanPref("kite.updates.tell", true);\n'
        + '  registry->RegisterStringPref("kite.vane.account", std::string());\n'
        + '  registry->RegisterListPref("kite.containers", kite::DefaultContainers());\n'
        + '  registry->RegisterDictionaryPref("kite.site_identity");\n'
        + '  registry->RegisterDictionaryPref("kite.workspaces");\n',
    )


ADS_MESSAGE = """#if BUILDFLAG(IS_ANDROID)
    if (messages::MessageDispatcherBridge::Get()
            ->IsMessagesEnabledForEmbedder()) {
      subresource_filter::AdsBlockedMessageDelegate::CreateForWebContents(
          GetWebContents());
      ads_blocked_message_delegate_ =
          subresource_filter::AdsBlockedMessageDelegate::FromWebContents(
              GetWebContents());
      ads_blocked_message_delegate_->ShowMessage();
    }
#endif

"""

ANDROID_FILES = ("android_bridge.cc", "android_bridge.h", "keystore_key_provider.cc", "keystore_key_provider.h")

ANDROID_SERVICES = ("containers", "helper_process", "page_translator", "secret_box", "sync_bookmarks", "sync_service", "translator_service", "update_service", "vane_account", "vpn_service")

ANDROID_SHARED = {"element_blocker", "farbling_key", "kite_blocked_count", "kite_page_activation_throttle", "link_cleaner", "page_rules", "page_shield", "screenshot_tool", "vpn_route"}

PROFILE_READY = (
    "void ChromeBrowserMainParts::PostProfileInit(Profile* profile,\n"
    "                                             bool is_initial_profile) {\n"
)

BROWSER_STARTED = (
    "void ChromeBrowserMainParts::PostBrowserStart() {\n"
    '  TRACE_EVENT0("startup", "ChromeBrowserMainParts::PostBrowserStart");\n'
)

PROFILE_PREFS = '  TRACE_EVENT0("browser", "chrome::RegisterProfilePrefs");\n'

ANDROID_PREFS = (
    "  registry->RegisterListPref(kite::kContainersPrefName, kite::DefaultContainers());\n",
    '  registry->RegisterDictionaryPref("kite.blocked_days");\n',
    '  registry->RegisterStringPref("kite.blocked_days_text", std::string());\n',
    '  registry->RegisterDictionaryPref("kite.ui");\n',
    '  registry->RegisterBooleanPref("kite.clean_links", true);\n',
    '  registry->RegisterDictionaryPref("kite.fingerprinting_off_sites");\n',
    '  registry->RegisterDictionaryPref("kite.hidden_parts");\n',
    '  registry->RegisterBooleanPref("kite.fingerprinting_protection", true);\n',
    '  registry->RegisterBooleanPref("kite.updates.tell", true);\n',
    '  registry->RegisterBooleanPref("kite.updates.news", true);\n',
    '  registry->RegisterStringPref("kite.vane.account", std::string());\n',
    '  registry->RegisterDictionaryPref("kite.workspaces");\n',
)


def quiet_shield_on_android(src):
    path = src / "components/subresource_filter/content/browser/profile_interaction_manager.cc"
    text = read(path)
    if "ads_blocked_message_delegate_->ShowMessage();" not in text:
        return
    if text.count(ADS_MESSAGE) != 1:
        raise FeatureError("profile_interaction_manager.cc changed; review the ads blocked message")
    write(path, text.replace(ADS_MESSAGE, "", 1))


GOOGLE_DECIDES = "  if (IsInSubresourceFilterRoot(&navigation_handle) && database_manager_) {\n"
KITE_DECIDES = """  if (IsInSubresourceFilterRoot(&navigation_handle) && database_manager_ &&
      !dealer_handle_) {
"""


def shield_every_site(src):
    manager = src / "components/subresource_filter/content/browser/content_subresource_filter_throttle_manager.cc"
    replace_once(manager, GOOGLE_DECIDES, KITE_DECIDES)


def android_sources():
    services = [f"{name}.{kind}" for name in ANDROID_SERVICES for kind in ("cc", "h")]
    return [f'      "kite/{name}",\n' for name in [*ANDROID_FILES, *services]]


def add_android_bridge(src, kite):
    folder = src / "chrome/browser/kite"
    folder.mkdir(parents=True, exist_ok=True)
    for name in ANDROID_FILES:
        shutil.copyfile(kite / "engine/kite/android/native" / name, folder / name)
    first = '      "incognito/android/incognito_utils_android.h",\n'
    replace_once(src / "chrome/browser/BUILD.gn", first, first + "".join(android_sources()))
    main = src / "chrome/browser/chrome_browser_main.cc"
    add_include(main, "chrome/browser/browser_process.h", "chrome/browser/kite/android_bridge.h")
    replace_once(main, BROWSER_STARTED, BROWSER_STARTED + "  kite::StartAndroidBridge();\n")


def add_missing_lines(path, lines):
    for before, line in zip(lines, lines[1:]):
        if line not in read(path):
            replace_once(path, before, before + line)


def forget_old_call_rules(src):
    calls = src / "chrome/browser/renderer_preferences_util.cc"
    replace_once(calls, CALL_RULES, "  prefs->webrtc_ip_handling_urls.clear();\n" + CALL_RULES)


def catch_up_android(src, kite):
    for name, folder in NATIVE_FILES.items():
        source, target = kite / "engine/kite/native" / name, src / folder / name
        if name.rsplit(".", 1)[0] not in ANDROID_SHARED.union(ANDROID_SERVICES):
            continue
        if not target.is_file() or target.read_bytes() != source.read_bytes():
            shutil.copyfile(source, target)
    add_missing_lines(src / "chrome/browser/BUILD.gn", android_sources())
    add_missing_lines(src / "chrome/browser/prefs/browser_prefs.cc", ANDROID_PREFS)
    forget_old_call_rules(src)


def apply_android(src, kite):
    copy_native_files(src, kite, ANDROID_SHARED.union(ANDROID_SERVICES))
    rules = add_shield(src, kite, android=True)
    quiet_shield_on_android(src)
    shield_every_site(src)
    no_gemini(src)
    add_search_engines(src, kite)
    use_kite_icon(src, kite)
    add_farbling(src, kite)
    add_link_cleaning(src, android=True)
    add_android_bridge(src, kite)
    add_android_element_blocker(src)
    preferences = src / "chrome/browser/prefs/browser_prefs.cc"
    add_include(preferences, "chrome/browser/browser_process_impl.h", "chrome/browser/kite/containers.h")
    replace_once(
        preferences,
        PROFILE_PREFS,
        PROFILE_PREFS + "".join(ANDROID_PREFS),
    )
    import kite_suggestions
    kite_suggestions.apply(src)
    import kite_containers
    kite_containers.apply_android(src)
    import kite_translate
    kite_translate.apply(src, kite, android=True)
    add_android_helpers(src, kite)
    add_sync(src)
    add_vpn(src)
    import kite_updates
    kite_updates.apply_android(src, kite)
    import kite_android_passwords
    kite_android_passwords.apply(src)
    stop_leak_lookups(src)
    return rules


def apply(src, kite):
    copy_native_files(src, kite)
    rules = add_shield(src, kite)
    add_first_start(src, kite)
    remove_other_first_page(src)
    add_search_engines(src, kite)
    use_kite_icon(src, kite)
    add_site_identity(src)
    add_tab_zoom(src)
    add_helpers(src, kite)
    add_vpn(src)
    add_farbling(src, kite)
    add_link_cleaning(src)
    add_menu(src)
    save_downloads_without_asking(src)
    name_profile_settings(src)
    register_prefs(src)
    restore_after_crash(src)
    no_gemini(src)
    stop_leak_lookups(src)
    add_profiles(src)
    choose_install_folder(src)
    add_sync(src)
    add_importing(src)
    import kite_panel
    kite_panel.apply(src)
    import kite_containers
    kite_containers.apply(src)
    import kite_passwords
    kite_passwords.apply(src)
    import kite_font
    kite_font.apply(src)
    import kite_updates
    kite_updates.apply(src, kite)
    import kite_background
    kite_background.apply(src)
    import kite_suggestions
    kite_suggestions.apply(src)
    import kite_look
    kite_look.apply(src, kite)
    import kite_tabs
    kite_tabs.apply(src, kite)
    import kite_sidebar
    kite_sidebar.apply(src, kite)
    import kite_translate
    kite_translate.apply(src, kite)
    return rules
