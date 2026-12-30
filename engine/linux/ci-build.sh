#!/bin/bash
set -euxo pipefail

. /repo/scripts/shared.sh

setup_paths

channel="$(cat /repo/.kite-channel)"
prepare_only="${_prepare_only:-false}"
final_part="${_gha_final:-false}"
slice_seconds="${KITE_SLICE_SECONDS:-18000}"

link_native_go() {
  local folder
  [ "$(uname -m)" = aarch64 ] || return 0
  folder="${_src_dir}/third_party/dawn/tools/golang/linux-arm64/bin"
  mkdir -p "${folder}"
  ln -sf "$(command -v go)" "${folder}/go"
  "${folder}/go" version
}

if [ "${prepare_only}" = true ]; then
  fetch_sources false false ""
  apply_patches
  bash /repo/kite/engine/linux/fixups.sh "${_src_dir}"
  apply_domsub
  bash /repo/kite/engine/linux/brand.sh "${_src_dir}" /repo/kite "${channel}"
  install_rustup
  write_gn_args
  fix_tool_downloading
  setup_toolchain
  link_native_go
  gn_gen
  exit 0
fi

export RUSTC_BOOTSTRAP=1
export RUSTFLAGS+=' -Clink-args=-Wl,-z,origin -Clink-args=-Wl,-rpath,$ORIGIN/../lib'

cd "${_src_dir}"
link_native_go
python3 /repo/kite/engine/reuse/small_fix.py "${_src_dir}"

list_errors() {
  awk '/^FAILED: / { left = 14 } /(error|fatal error): / { print; next } /^\[[0-9]+\// { left = 0 } left > 0 { print; left-- }' "$1" | awk '!seen[$0]++' | cut -c1-420
}

kite_files=(
  chrome/browser/password_manager/chrome_password_manager_client.cc
  components/password_manager/core/browser/password_store/kite_password_database.cc
  components/password_manager/core/browser/password_store/kite_password_keys.cc
  components/password_manager/core/browser/password_store/kite_password_lock.cc
  components/password_manager/core/browser/password_store/login_database.cc
  components/password_manager/core/browser/password_store/login_database_posix.cc
  chrome/browser/kite/translator_service.cc
  components/translate/content/browser/content_translate_driver.cc
  components/translate/core/browser/translate_language_list.cc
  skia/ext/font_utils.cc
  ui/gfx/platform_font_skia.cc
  ui/gfx/render_text_harfbuzz.cc
  ui/compositor/layer.cc
  ui/views/bubble/bubble_frame_view.cc
  ui/views/controls/menu/menu_controller.cc
  ui/views/controls/menu/menu_host.cc
  ui/views/controls/menu/menu_item_view.cc
  ui/views/controls/menu/menu_scroll_view_container.cc
  ui/views/kite_glass.cc
  ui/views/kite_tab_motion.cc
  ui/views/controls/label.cc
  ui/compositor/compositor.cc
  ui/views/widget/desktop_aura/desktop_native_widget_aura.cc
  components/omnibox/browser/autocomplete_input.cc
  components/page_info/page_info.cc
  components/url_formatter/url_fixer.cc
  chrome/browser/browser_features.cc
  chrome/browser/about_flags.cc
  chrome/browser/browser_process_impl.cc
  chrome/browser/chrome_browser_main.cc
  chrome/browser/browsing_data/chrome_browsing_data_remover_delegate.cc
  chrome/browser/chrome_content_browser_client.cc
  chrome/browser/extensions/chrome_content_browser_client_extensions_part.cc
  chrome/browser/extensions/updater/extension_updater.cc
  chrome/browser/first_run/first_run.cc
  chrome/browser/kite/containers.cc
  chrome/browser/kite/farbling_key.cc
  chrome/browser/kite/helper_process.cc
  chrome/browser/kite/kite_card.cc
  chrome/browser/kite/kite_menu.cc
  chrome/browser/kite/kite_menu_rows.cc
  chrome/browser/kite/kite_panel.cc
  chrome/browser/kite/kite_popover.cc
  chrome/browser/kite/link_cleaner.cc
  chrome/browser/kite/new_profile.cc
  chrome/browser/kite/page_motion.cc
  chrome/browser/kite/page_translator.cc
  chrome/browser/kite/password_lock.cc
  chrome/browser/kite/secret_box.cc
  chrome/browser/kite/site_identity.cc
  chrome/browser/importer/external_process_importer_client.cc
  chrome/browser/importer/importer_list.cc
  chrome/browser/importer/importer_uma.cc
  chrome/browser/importer/kite_browser_profiles.cc
  chrome/browser/kite/sync_bookmarks.cc
  chrome/browser/kite/sync_service.cc
  chrome/browser/kite/tab_grouping.cc
  chrome/browser/kite/toolbar_buttons.cc
  chrome/browser/kite/update_service.cc
  chrome/browser/kite/vane_account.cc
  chrome/browser/kite/vpn_route.cc
  chrome/browser/kite/vpn_service.cc
  chrome/browser/net/proxy_config_monitor.cc
  chrome/browser/net/stub_resolver_config_reader.cc
  chrome/browser/net/system_network_context_manager.cc
  chrome/browser/prefs/browser_prefs.cc
  chrome/browser/renderer_context_menu/render_view_context_menu.cc
  chrome/browser/renderer_preferences_util.cc
  chrome/browser/sessions/session_service_base.cc
  chrome/browser/sharing_hub/sharing_hub_features.cc
  chrome/browser/download/download_prefs.cc
  chrome/browser/subresource_filter/chrome_content_subresource_filter_web_contents_helper_factory.cc
  chrome/browser/ui/accelerator_table.cc
  chrome/browser/ui/browser_command_controller.cc
  chrome/browser/ui/browser_live_tab_context.cc
  chrome/browser/ui/browser_tabrestore.cc
  chrome/browser/ui/browser_view_prefs.cc
  chrome/browser/ui/color/chrome_color_mixers.cc
  chrome/browser/ui/layout_constants.cc
  chrome/browser/ui/navigator/browser_navigator.cc
  chrome/browser/ui/side_panel/side_panel_entry_id.cc
  chrome/browser/ui/side_panel/side_panel_metrics.cc
  chrome/browser/ui/tabs/tab_strip_prefs.cc
  chrome/browser/ui/tabs/tab_style.cc
  chrome/browser/ui/toolbar/app_menu_model.cc
  chrome/browser/ui/views/external_protocol_dialog.cc
  chrome/browser/ui/views/frame/browser_view.cc
  chrome/browser/ui/views/frame/horizontal_tab_strip_region_view.cc
  chrome/browser/ui/views/frame/layout/browser_view_tabbed_layout_impl.cc
  chrome/browser/ui/views/frame/vertical_tab_strip_region_view.cc
  chrome/browser/ui/views/status_bubble_views.cc
  chrome/browser/ui/views/side_panel/side_panel_toolbar_pinning_controller.cc
  chrome/browser/ui/views/tabs/common/horizontal_tab_style_views.cc
  chrome/browser/ui/views/tabs/common/tab_collection_animating_layout_manager.cc
  chrome/browser/ui/views/tabs/tab_container.cc
  chrome/browser/ui/views/toolbar/toolbar_view.cc
  chrome/browser/ui/views/toolbar/app_menu.cc
  chrome/browser/ui/views/web_apps/web_app_detailed_install_dialog.cc
  chrome/browser/ui/views/web_apps/web_app_diy_install_dialog.cc
  chrome/browser/ui/views/web_apps/web_app_simple_install_dialog.cc
  chrome/browser/ui/webui/chrome_web_ui_configs.cc
  chrome/browser/ui/webui/kite/kite_containers_handler.cc
  chrome/browser/ui/webui/kite/kite_downloads_handler.cc
  chrome/browser/ui/webui/kite/kite_languages_handler.cc
  chrome/browser/ui/webui/kite/kite_profiles_handler.cc
  chrome/browser/ui/webui/kite/kite_panel_handler.cc
  chrome/browser/ui/webui/kite/kite_password_handler.cc
  chrome/browser/ui/webui/kite/kite_translator_handler.cc
  chrome/browser/ui/webui/kite/kite_prefs_handler.cc
  chrome/browser/ui/webui/kite/kite_sites_handler.cc
  chrome/browser/ui/webui/kite/kite_start_handler.cc
  chrome/browser/ui/webui/kite/kite_sync_handler.cc
  chrome/browser/ui/webui/kite/kite_ui.cc
  chrome/browser/ui/webui/kite/kite_update_handler.cc
  chrome/browser/ui/webui/kite/kite_vane_handler.cc
  chrome/browser/ui/webui/kite/kite_vpn_handler.cc
  chrome/browser/ui/webui/kite/kite_workspaces_handler.cc
  chrome/browser/ui/webui/new_tab_page_third_party/new_tab_page_third_party_ui.cc
  chrome/utility/importer/importer_creator.cc
  chrome/utility/importer/kite_chromium_importer.cc
  components/search_engines/search_engines_switches.cc
  components/search_engines/template_url_prepopulate_data.cc
  components/subresource_filter/content/browser/content_subresource_filter_throttle_manager.cc
  components/subresource_filter/content/browser/kite_blocked_count.cc
  components/subresource_filter/content/browser/kite_page_activation_throttle.cc
  components/subresource_filter/content/renderer/subresource_filter_agent.cc
  components/subresource_filter/content/renderer/web_document_subresource_filter_impl.cc
  components/translate/core/browser/translate_manager.cc
  components/translate/core/browser/translate_prefs.cc
  components/translate/core/browser/translate_script.cc
  extensions/browser/updater/extension_downloader.cc
  extensions/browser/webstore_installer.cc
  extensions/common/extension_urls.cc
  chrome/renderer/chrome_content_renderer_client.cc
  chrome/renderer/kite/page_rules.cc
  chrome/renderer/kite/page_shield.cc
  third_party/blink/renderer/core/frame/kite_farbling_seed.cc
  third_party/blink/renderer/core/frame/navigator_concurrent_hardware.cc
  third_party/blink/renderer/core/html/canvas/canvas_async_blob_creator.cc
  third_party/blink/renderer/core/html/canvas/html_canvas_element.cc
  third_party/blink/renderer/modules/canvas/canvas2d/base_rendering_context_2d.cc
  third_party/blink/renderer/modules/webaudio/analyser_node.cc
  third_party/blink/renderer/modules/webaudio/offline_audio_context.cc
  third_party/blink/renderer/modules/webgl/webgl_rendering_context_base.cc
  third_party/blink/renderer/platform/kite/kite_farbling.cc
  chrome/browser/background/extensions/background_mode_manager.cc
  chrome/browser/kite/element_blocker.cc
  chrome/browser/kite/crash_restore.cc
  chrome/browser/kite/screenshot_tool.cc
  chrome/browser/prefs/session_startup_pref.cc
  chrome/browser/ui/views/session_crashed_bubble_view.cc
  components/omnibox/browser/remote_suggestions_service.cc
  components/omnibox/browser/omnibox_field_trial.cc
  chrome/browser/profiles/profile.cc
  chrome/browser/profiles/profile_manager.cc
  chrome/browser/profiles/profiles_state.cc
  chrome/browser/ui/views/profiles/profile_menu_view.cc
  chrome/browser/ui/browser_commands.cc
  chrome/browser/ui/chrome_pages.cc
  chrome/browser/ui/content_settings/content_setting_image_model.cc
  chrome/browser/ui/toasts/toast_view.cc
  chrome/browser/ui/views/download/bubble/download_toolbar_ui_controller.cc
  chrome/browser/ui/views/infobars/confirm_infobar.cc
  chrome/browser/ui/views/infobars/infobar_container_view.cc
  chrome/browser/ui/views/infobars/infobar_view.cc
  chrome/browser/ui/views/location_bar/cookie_controls/cookie_controls_page_action_controller.cc
  chrome/browser/ui/views/location_bar/location_bar_view.cc
  chrome/browser/ui/views/page_info/page_info_bubble_view.cc
  ui/views/controls/menu/menu_config.cc
  components/error_page/common/localized_error.cc
  chrome/browser/ui/webui/chrome_urls/chrome_urls_ui.cc
  content/browser/webui/web_ui_url_loader_factory.cc
  content/browser/web_contents/web_contents_impl.cc
)
checked=out/Default/.kite-files-compiled
if [ ! -f "${checked}" ]; then
  targets=()
  for file in "${kite_files[@]}"; do targets+=("../../${file}^"); done
  targets+=(obj/chrome/app/vector_icons/vector_icons/vector_icons.o)
  SECONDS=0
  set +e
  timeout -k 5m -s INT "${slice_seconds}s" ninja -k 0 -C out/Default "${targets[@]}" 2>&1 | tee /tmp/kite-files.log
  rc=${PIPESTATUS[0]}
  set -e
  slice_seconds=$((slice_seconds - SECONDS))
  if [ "${rc}" -eq 0 ]; then
    touch "${checked}"
    echo "::notice title=Kite files compile::Kite's own C++ compiled in $((SECONDS / 60)) minutes."
  elif [ "${rc}" -ne 124 ]; then
    { set +x; } 2>/dev/null
    echo "== Kite: every error in Kite's own files"
    list_errors /tmp/kite-files.log | head -90 | tee /tmp/kite-errors.log
    for start in 1 9 17 25 33 41; do
      part="$(sed -n "${start},$((start + 7))p" /tmp/kite-errors.log | sed -e 's/%/%25/g' | awk '{printf "%s%%0A", $0}')"
      [ -z "${part}" ] || echo "::error title=Kite compile errors from ${start}::${part}"
    done
    exit "${rc}"
  fi
fi
if [ -f /repo/.kite-check-only ]; then
  [ -f "${checked}" ] || { echo "Kite's files did not finish compiling in time."; exit 1; }
  echo "status=completed" >> "${GITHUB_OUTPUT}"
  exit 0
fi
[ "${slice_seconds}" -gt 60 ] || slice_seconds=60

set +e
timeout -k 5m -s INT "${slice_seconds}s" ninja -k 0 -C out/Default chrome chromedriver 2>&1 | tee /tmp/compile.log
rc=${PIPESTATUS[0]}
set -e

if [ "${final_part}" != true ] && [ "${rc}" -eq 124 ]; then
  echo "Slice of ${slice_seconds}s used up; the next job continues the build."
  echo "status=running" >> "${GITHUB_OUTPUT}"
  exit 0
fi

if [ "${rc}" -eq 0 ] && [ -x "${_out_dir}/chrome" ] && [ -x "${_out_dir}/chromedriver" ]; then
  echo "status=completed" >> "${GITHUB_OUTPUT}"
elif [ "${rc}" -ne 0 ]; then
  { set +x; } 2>/dev/null
  echo "== Kite: every error"
  list_errors /tmp/compile.log | tail -70
fi

exit "${rc}"
