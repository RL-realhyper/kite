#!/bin/bash
set -euo pipefail

step="$1"
arch="${ARCH:?ARCH must be arm64 or x64}"
channel="${KITE_CHANNEL:?}"
version="${CHROMIUM_VERSION:?}"
work="${KITE_WORK:-${GITHUB_WORKSPACE:-$PWD}/work}"
kite="${GITHUB_WORKSPACE:-$PWD}/kite"
depot_tools_ref=70fc439585e87abc00bf2a2f320f275ebb61beab
ungoogled_ref="${version}-1"
slice_seconds="${KITE_SLICE_SECONDS:-15600}"
src="${work}/src"
out="${src}/out/Kite"

case "${channel}" in
  beta) package="io.github.rl_realhyper.kite.beta" ;;
  nightly) package="io.github.rl_realhyper.kite.nightly" ;;
  stable) package="io.github.rl_realhyper.kite" ;;
  *) echo "unknown channel: ${channel}" >&2; exit 1 ;;
esac

depot_tools() {
  local dir="${work}/depot_tools"
  if [ ! -d "${dir}" ]; then
    git init -q "${dir}"
    git -C "${dir}" fetch -q --depth 1 https://chromium.googlesource.com/chromium/tools/depot_tools.git "${depot_tools_ref}"
    git -C "${dir}" checkout -q FETCH_HEAD
  fi
  export PATH="${dir}:${PATH}"
  export DEPOT_TOOLS_UPDATE=0
  export DEPOT_TOOLS_METRICS=0
  [ -f "${dir}/python3_bin_reldir.txt" ] || "${dir}/ensure_bootstrap"
}

build_pages() {
  echo "== Kite: pages"
  (cd "${kite}" && npm ci --no-audit --no-fund && npm run ui:build)
}

refresh_pages() {
  local mark="${src}/.kite-pages"
  if [ ! -d "${kite}/chromium-ui/dist-webui" ] || [ "$(cat "${mark}" 2>/dev/null)" = "${GITHUB_RUN_ID:-}" ]; then return 0; fi
  python3 "${kite}/engine/android/pages.py" "${src}" "${kite}"
  echo "${GITHUB_RUN_ID:-}" > "${mark}"
}

build_helpers() {
  echo "== Kite: sync and VPN helpers"
  (cd "${kite}" && npm run helpers:build -- android)
}

free_disk() {
  sudo rm -rf /usr/local/lib/android /usr/local/.ghcup /usr/lib/jvm /usr/lib/google-cloud-sdk /usr/lib/dotnet /usr/share/swift /opt/hostedtoolcache /usr/local/share/powershell /usr/local/share/chromium /usr/local/lib/node_modules
  sudo docker image prune --all --force >/dev/null 2>&1 || true
  df -h /
}

fetch() {
  mkdir -p "${work}"
  cat > "${work}/.gclient" <<EOF
solutions = [{
  "name": "src",
  "url": "https://chromium.googlesource.com/chromium/src.git@refs/tags/${version}",
  "managed": False,
  "custom_deps": {},
  "custom_vars": {"checkout_pgo_profiles": False, "checkout_nacl": False},
}]
target_os = ["android"]
EOF
  echo "== Kite: gclient sync"
  (cd "${work}" && gclient sync --no-history --shallow --nohooks -D --jobs 8)
  echo "== Kite: build dependencies"
  sudo apt-get update -qq
  sudo "${src}/build/install-build-deps.sh" --android --no-prompt --no-chromeos-fonts
  echo "== Kite: gclient hooks"
  (cd "${work}" && gclient runhooks)
  echo "== Kite: host sysroot"
  python3 "${src}/build/linux/sysroot_scripts/install-sysroot.py" --arch=amd64
  python3 "${src}/build/linux/sysroot_scripts/install-sysroot.py" --arch=i386
  df -h /
}

ungoogle() {
  local ug="${work}/ungoogled-chromium"
  git clone -q --depth 1 --branch "${ungoogled_ref}" https://github.com/ungoogled-software/ungoogled-chromium.git "${ug}"
  [ "$(tr -d '[:space:]' < "${ug}/chromium_version.txt")" = "${version}" ] || { echo "::error title=Version mismatch::ungoogled-chromium ${ungoogled_ref} is not Chromium ${version}"; exit 1; }
  echo "== Kite: ungoogled-chromium patches"
  grep -vxF -f "${kite}/engine/android/skip-patches.txt" "${ug}/patches/series" > "${ug}/patches/series.android" || true
  mv "${ug}/patches/series.android" "${ug}/patches/series"
  python3 "${ug}/utils/patches.py" apply "${src}" "${ug}/patches"
  if [ -d "${kite}/patches" ] && ls "${kite}"/patches/*.patch >/dev/null 2>&1; then
    for patch in "${kite}"/patches/*.patch; do
      patch -d "${src}" -p1 --no-backup-if-mismatch < "${patch}"
    done
  fi
  echo "== Kite: domain substitution"
  python3 "${ug}/utils/domain_substitution.py" apply -r "${ug}/domain_regex.list" -f "${ug}/domain_substitution.list" -c "${work}/domsub-cache.tar.gz" "${src}" 2>&1 | grep -v "Skipping non-existent path" || [ "${PIPESTATUS[0]}" -eq 0 ]
}

write_args() {
  mkdir -p "${out}"
  cat > "${out}/args.gn" <<EOF
target_os = "android"
target_cpu = "${arch}"
is_official_build = true
is_debug = false
is_component_build = false
symbol_level = 0
blink_symbol_level = 0
v8_symbol_level = 0
dcheck_always_on = false
chrome_pgo_phase = 0
treat_warnings_as_errors = false
disable_fieldtrial_testing_config = true
enable_reporting = false
enable_remoting = false
enable_mdns = false
enable_service_discovery = false
google_api_key = ""
google_default_client_id = ""
google_default_client_secret = ""
use_official_google_api_keys = false
enable_chrome_android_internal = false
android_static_analysis = "off"
chrome_public_manifest_package = "${package}"
proprietary_codecs = true
ffmpeg_branding = "Chrome"
EOF
  echo "== Kite: gn gen"
  if ! (cd "${src}" && gn gen "${out#"${src}/"}") > "${work}/gn.log" 2>&1; then
    cat "${work}/gn.log"
    echo "== Kite: start of the gn error"
    grep -m1 -A20 "^ERROR" "${work}/gn.log" || head -25 "${work}/gn.log"
    return 1
  fi
  cat "${work}/gn.log"
}

add_swap() {
  if [ -f /kite-swap ] || ! command -v sudo > /dev/null; then return 0; fi
  { sudo -n fallocate -l 8G /kite-swap && sudo -n chmod 600 /kite-swap && sudo -n mkswap /kite-swap > /dev/null && sudo -n swapon /kite-swap; } || echo "no extra swap"
  free -h | sed -n 1,3p
}

compile() {
  local final="$1"
  add_swap
  cd "${src}"
  local started="${SECONDS}"
  set +e
  timeout -k 5m -s INT "${slice_seconds}s" autoninja -k 0 -C "${out#"${src}/"}" chrome_public_apk 2>&1 | tee -a "${RUNNER_TEMP:-/tmp}/engine.log"
  local rc=${PIPESTATUS[0]}
  set -e
  local progress
  progress="$(grep -oE '^\[[0-9,]+/[0-9,]+\]' "${RUNNER_TEMP:-/tmp}/engine.log" | tail -1 || true)"
  echo "::notice title=Android ${arch} progress::Compiled ${progress:-nothing yet}. Free disk: $(df -h / | awk 'NR==2 {print $4}')"
  if [ "${rc}" -eq 0 ] && [ -f "${out}/apks/ChromePublic.apk" ]; then
    echo "status=completed" >> "${GITHUB_OUTPUT}"
    return 0
  fi
  if [ "${final}" != true ] && { [ "${rc}" -eq 124 ] || { [ "${rc}" -eq 137 ] && [ $((SECONDS - started)) -ge "${slice_seconds}" ]; }; }; then
    echo "status=running" >> "${GITHUB_OUTPUT}"
    return 0
  fi
  local log="${RUNNER_TEMP:-/tmp}/engine.log"
  echo "status=broken" >> "${GITHUB_OUTPUT}"
  report_errors "${log}" "${progress}"
  list_missing
  return "${rc}"
}

list_missing() {
  grep -q "undefined symbol" "${RUNNER_TEMP:-/tmp}/engine.log" || return 0
  local link missing="${RUNNER_TEMP:-/tmp}/missing.log"
  link="$(cd "${out}" && ninja -t commands libchrome.so | tail -n 1)"
  (cd "${out}" && eval "${link} -Wl,--error-limit=0") > "${missing}" 2>&1 || true
  grep -oE 'undefined symbol: .*' "${missing}" | sort -u > "${missing}.symbols" || true
  grep -E 'undefined symbol|>>> referenced by [^ ]+\.cc$' "${missing}" | grep -oE 'undefined symbol: .*|referenced by [^ ]+\.cc$' | awk '/^undefined/ {s=$0; next} {print s " <- " $3}' | sort -u > "${missing}.callers" || true
  echo "::notice title=Android missing symbols::$(wc -l < "${missing}.symbols") different symbols are missing"
  local start part
  for start in 1 41 81 121 161 201 241 281; do
    part="$(sed -n "${start},$((start + 39))p" "${missing}.callers" | cut -c1-230 | sed -e 's/%/%25/g' | awk '{printf "%s%%0A", $0}')"
    [ -z "${part}" ] || echo "::error title=Missing from ${start}::${part}"
  done
}

report_errors() {
  local log="$1" steps="$2" start part
  grep -vE '^\[[0-9,]+/' "${log}" | grep -E -A4 "error:|rror: |FAILED:" | awk '!seen[$0]++' | cut -c1-360 | head -126 > "${log}.errors" || true
  for start in 1 19 37 55 73 91 109; do
    part="$(sed -n "${start},$((start + 17))p" "${log}.errors" | sed -e 's/%/%25/g' | awk '{printf "%s%%0A", $0}')"
    [ -z "${part}" ] || echo "::error title=Android errors from line ${start} (${steps})::${part}"
  done
}

check() {
  add_swap
  cd "${src}"
  local log="${RUNNER_TEMP:-/tmp}/check.log"
  local files=(
    chrome/browser/browser_process_impl.cc
    chrome/browser/chrome_content_browser_client.cc
    chrome/browser/flags/android/chrome_feature_list.cc
    chrome/browser/chrome_browser_main.cc
    chrome/browser/kite/android_bridge.cc
    chrome/browser/android/compositor/scene_layer/static_tab_scene_layer.cc
    chrome/browser/kite/farbling_key.cc
    chrome/browser/kite/helper_process.cc
    chrome/browser/kite/keystore_key_provider.cc
    chrome/browser/kite/link_cleaner.cc
    chrome/browser/kite/secret_box.cc
    chrome/browser/kite/sync_bookmarks.cc
    chrome/browser/kite/sync_service.cc
    chrome/browser/kite/update_service.cc
    chrome/browser/kite/vane_account.cc
    chrome/browser/kite/vpn_route.cc
    chrome/browser/kite/vpn_service.cc
    chrome/browser/net/proxy_config_monitor.cc
    chrome/browser/net/stub_resolver_config_reader.cc
    chrome/browser/net/system_network_context_manager.cc
    chrome/browser/renderer_preferences_util.cc
    chrome/browser/prefs/browser_prefs.cc
    chrome/browser/ui/webui/chrome_web_ui_configs.cc
    chrome/browser/password_manager/factories/password_manager_settings_service_factory.cc
    chrome/browser/password_manager/factories/password_store_backend_factory.cc
    chrome/browser/ui/webui/kite/kite_android_handler.cc
    chrome/browser/ui/webui/kite/kite_prefs_handler.cc
    chrome/browser/ui/webui/kite/kite_saved_passwords_handler.cc
    chrome/browser/ui/webui/kite/kite_sync_handler.cc
    chrome/browser/ui/webui/kite/kite_ui_android.cc
    chrome/browser/ui/webui/kite/kite_update_handler.cc
    chrome/browser/ui/webui/kite/kite_vane_handler.cc
    chrome/browser/ui/webui/kite/kite_vpn_handler.cc
    chrome/browser/ui/webui/kite/kite_workspaces_handler.cc
    chrome/renderer/chrome_content_renderer_client.cc
    chrome/renderer/kite/page_rules.cc
    chrome/renderer/kite/page_shield.cc
    components/password_manager/core/browser/password_store/login_database.cc
    components/password_manager/core/browser/password_store/login_database_async_helper.cc
    components/password_manager/core/browser/password_store/login_database_posix.cc
    components/password_manager/core/browser/password_store/password_store_built_in_backend.cc
    components/password_manager/core/browser/password_store_factory_util.cc
    components/subresource_filter/content/renderer/subresource_filter_agent.cc
    components/subresource_filter/content/renderer/web_document_subresource_filter_impl.cc
    components/search_engines/search_engines_switches.cc
    components/search_engines/template_url_prepopulate_data.cc
    components/subresource_filter/content/browser/content_subresource_filter_throttle_manager.cc
    components/subresource_filter/content/browser/kite_blocked_count.cc
    components/subresource_filter/content/browser/kite_page_activation_throttle.cc
    components/subresource_filter/content/browser/profile_interaction_manager.cc
    third_party/blink/renderer/core/frame/kite_farbling_seed.cc
    third_party/blink/renderer/platform/kite/kite_farbling.cc
  )
  local targets=(chrome/android:chrome_java chrome/android:chrome_app_java_resources chrome/browser/kite/helpers)
  local file object
  for file in "${files[@]}"; do
    object="$(gn outputs "${out}" "//${file}" | grep -E '(^|/)obj/.*\.o$' | grep -v 'android_clang_arm/' | head -1 || true)"
    object="${object#"${out#"${src}/"}/"}"
    if [ -z "${object}" ]; then
      echo "::error title=Android check::No compile step found for ${file}"
      gn outputs "${out}" "//${file}" | head -5
      return 1
    fi
    targets+=("${object}")
  done
  printf 'checking %s\n' "${targets[@]}"
  local rc=0
  timeout -k 2m -s INT "${slice_seconds}s" autoninja -k 0 -C "${out#"${src}/"}" "${targets[@]}" 2>&1 | tee "${log}" || rc=$?
  local steps
  steps="$(grep -oE '^\[[0-9,]+/[0-9,]+\]' "${log}" | tail -1 || true)"
  if [ "${rc}" -eq 0 ]; then
    echo "::notice title=Kite for Android compiles::${steps}"
    return 0
  fi
  report_errors "${log}" "${steps}"
  return "${rc}"
}

pack() {
  mkdir -p "${GITHUB_WORKSPACE}/tree"
  find "${src}" -name .git -prune -exec rm -rf {} + 2>/dev/null || true
  tar -C "${work}" --remove-files -cf - src depot_tools | zstd -T0 -3 | split -b 4000m - "${GITHUB_WORKSPACE}/tree/tree.tar.zst."
  ls -la "${GITHUB_WORKSPACE}/tree"
  df -h /
}

unpack() {
  mkdir -p "${work}"
  df -h / /mnt || true
  local problems="${RUNNER_TEMP:-/tmp}/unpack.log"
  if ! { for chunk in "${GITHUB_WORKSPACE}"/tree/tree.tar.zst.*; do
    cat "${chunk}"
    rm -f "${chunk}"
  done | zstd -d | tar -C "${work}" -xf -; } 2> "${problems}"; then
    echo "::error title=Could not unpack the build::$(head -c 600 "${problems}" | tr '\n' ' ') Free disk: $(df -h / | awk 'NR==2 {print $4 " of " $2}')"
    return 1
  fi
  python3 "${kite}/engine/android/fixups.py" "${src}"
  refresh_pages
  df -h /
}

collect() {
  grep -q "kKiteVersion\[\] = \"${KITE_VERSION:?}\"" "${src}/chrome/browser/kite/kite_version.h" || { echo "::error title=Wrong version::$(grep kKiteVersion "${src}/chrome/browser/kite/kite_version.h")"; return 1; }
  local name="kite-${channel}-${KITE_VERSION:?}-android-${arch}.apk"
  mkdir -p "${GITHUB_WORKSPACE}/apk"
  cp "${out}/apks/ChromePublic.apk" "${GITHUB_WORKSPACE}/apk/${name}"
  local library
  library="$(find "${out}/lib.unstripped" -maxdepth 1 -name 'libchrome*.so' 2>/dev/null | head -n 1)"
  mkdir -p "${GITHUB_WORKSPACE}/names"
  [ -z "${library}" ] || nm -nC --defined-only "${library}" 2>/dev/null | grep -E '^[0-9a-f]+ [tTwW] ' | gzip > "${GITHUB_WORKSPACE}/names/names.gz" || true
  ls -la "${GITHUB_WORKSPACE}/apk"
}

case "${step}" in
  prepare)
    build_pages
    build_helpers
    free_disk
    depot_tools
    fetch
    ungoogle
    echo "== Kite: Android fix-ups"
    python3 "${kite}/engine/android/fixups.py" "${src}"
    echo "== Kite: branding"
    python3 "${kite}/engine/brand.py" "${src}" "${kite}" "${channel}" android
    write_args
    ;;
  compile)
    sudo apt-get update -qq
    sudo "${src}/build/install-build-deps.sh" --android --no-prompt --no-chromeos-fonts >/dev/null
    depot_tools
    compile "${2:-false}"
    ;;
  check) depot_tools; check ;;
  pack) pack ;;
  free) build_pages; free_disk ;;
  unpack) unpack ;;
  collect) collect ;;
  *) echo "unknown step: ${step}" >&2; exit 2 ;;
esac
