import os
import re
from datetime import datetime, timezone

import kite_features as features

REGION = "chrome/browser/ui/views/frame/vertical_tab_strip_region_view"

OLD_HIDDEN_WIDTH = "constexpr int kHiddenSidebarWidth = 6;\n"
HIDDEN_WIDTH = """constexpr int kHiddenSidebarWidth = 0;
constexpr int kEdgeReach = 8;
constexpr int kFrameReach = 16;
"""
SIDEBAR_FOLLOWS = """  const bool hidden = browser_view()->GetProfile()->GetPrefs()->GetBoolean(
      "kite.hide_tab_sidebar");
  if (state_controller_->IsCollapsed() != hidden) {
    state_controller_->RequestCollapse(hidden);
  }
"""
OLD_SIDEBAR_FOLLOWS = """  if (browser_view()->GetProfile()->GetPrefs()->GetBoolean(
          "kite.hide_tab_sidebar") &&
      !state_controller_->IsCollapsed()) {
    state_controller_->RequestCollapse(true);
  }
"""
SMALL_FIX = [f"{REGION}.cc", OLD_SIDEBAR_FOLLOWS, SIDEBAR_FOLLOWS]
WATCHED = '#include "components/prefs/pref_change_registrar.h"\n'
MOTION = '#include "ui/views/kite_tab_motion.h"\n'
OLD_MEMBERS = """  int RestingWidth() const;
  void OnHideSidebarChanged();

  PrefChangeRegistrar hide_sidebar_setting_;
"""
MEMBERS = """  bool HidesWhenIdle() const;
  bool IsMouseNear() const;
  int RestingWidth() const;
  void WatchMouse();
  void HideIfWanted();
  void OnHideSidebarChanged();

  PrefChangeRegistrar hide_sidebar_setting_;
  std::unique_ptr<views::KiteMouseWatch> mouse_watch_;
  base::OneShotTimer hide_when_ready_;
"""

OLD_HIDING = """int VerticalTabStripRegionView::RestingWidth() const {
  return state_controller_->IsExpandOnHoverEnabled() &&
                 browser_view()->GetProfile()->GetPrefs()->GetBoolean(
                     "kite.hide_tab_sidebar")
             ? kHiddenSidebarWidth
             : tabs::kVerticalTabStripCollapsedWidth;
}

void VerticalTabStripRegionView::OnHideSidebarChanged() {
"""
HIDING = """bool VerticalTabStripRegionView::HidesWhenIdle() const {
  return state_controller_->IsExpandOnHoverEnabled() &&
         browser_view()->GetProfile()->GetPrefs()->GetBoolean(
             "kite.hide_tab_sidebar");
}

bool VerticalTabStripRegionView::IsMouseNear() const {
  if (IsMouseHovered()) {
    return true;
  }
  if (!HidesWhenIdle() || !GetWidget() || !IsDrawn()) {
    return false;
  }
  gfx::Point mouse = display::Screen::Get()->GetCursorScreenPoint();
  if (!GetWidget()->GetWindowBoundsInScreen().Contains(mouse)) {
    return false;
  }
  views::View::ConvertPointFromScreen(this, &mouse);
  return mouse.x() >= -kFrameReach && mouse.x() < width() + kEdgeReach &&
         mouse.y() >= 0 && mouse.y() < height();
}

int VerticalTabStripRegionView::RestingWidth() const {
  return HidesWhenIdle() ? kHiddenSidebarWidth
                         : tabs::kVerticalTabStripCollapsedWidth;
}

void VerticalTabStripRegionView::WatchMouse() {
  mouse_watch_.reset();
  content_area_view_->SetClipLayerToVisibleBounds(HidesWhenIdle());
  if (GetWidget() && HidesWhenIdle()) {
    mouse_watch_ = std::make_unique<views::KiteMouseWatch>(
        GetWidget()->GetNativeWindow(),
        base::BindRepeating(
            &VerticalTabStripRegionView::UpdateExpandOnHoverState,
            base::Unretained(this), std::optional<bool>()));
  }
}

void VerticalTabStripRegionView::HideIfWanted() {
  if (tab_strip_view() && HidesWhenIdle() &&
      !state_controller_->IsCollapsed()) {
    state_controller_->RequestCollapse(true);
  }
}

void VerticalTabStripRegionView::OnHideSidebarChanged() {
  WatchMouse();
  if (tab_strip_view()) {
    OnCollapseStateChanged(state_controller_->GetCollapseState());
  }
"""
RESTING_WIDTH = HIDING + SIDEBAR_FOLLOWS + """  PreferredSizeChanged();
}

"""
MINIMUM_SIZE = "gfx::Size VerticalTabStripRegionView::GetMinimumSize() const {\n"
SHADOW_HEIGHT = "constexpr int kExpandOnHoverShadowElevation = 4;\n"
RESTING = "                         ? tabs::kVerticalTabStripCollapsedWidth\n                         : tabs::kVerticalTabStripUncollapsedMinWidth);\n"
GROWING = "      std::max(0, target_collapse_state_.uncollapsed_width -\n                      tabs::kVerticalTabStripCollapsedWidth);\n"
GROWN = "  size.set_width(tabs::kVerticalTabStripCollapsedWidth +\n"
DELEGATE_SET = "  state_controller_->SetDelegate(this);\n"
WATCH_SETTING = """  hide_sidebar_setting_.Init(browser_view->GetProfile()->GetPrefs());
  hide_sidebar_setting_.Add(
      "kite.hide_tab_sidebar",
      base::BindRepeating(&VerticalTabStripRegionView::OnHideSidebarChanged,
                          base::Unretained(this)));
"""
INSTALL_PERMISSION = '    <uses-permission-sdk-23 android:name="android.permission.REQUEST_INSTALL_PACKAGES"/>\n'
QUIET_UPDATES = '    <uses-permission android:name="android.permission.UPDATE_PACKAGES_WITHOUT_USER_ACTION" />\n'
CONTROLLER = "  const raw_ptr<tabs::VerticalTabStripStateController> state_controller_;\n"


def version_of(kite, channel):
    core = features.read(kite / "engine/version.txt").strip()
    if channel == "beta":
        return core
    stable = re.sub(r"-.*$", "", core)
    return stable if channel == "stable" else f"{stable}-nightly.{datetime.now(timezone.utc):%Y%m%d}"


def write_version(src, kite):
    channel = os.environ.get("KITE_CHANNEL", "beta")
    if channel not in ("stable", "beta", "nightly"):
        raise features.FeatureError(f"unknown channel: {channel}")
    releases = "nightly.json" if channel == "nightly" else "releases.json"
    header = src / "chrome/browser/kite/kite_version.h"
    text = (
        "#ifndef CHROME_BROWSER_KITE_KITE_VERSION_H_\n#define CHROME_BROWSER_KITE_KITE_VERSION_H_\n\n"
        "namespace kite {\n\n"
        f'inline constexpr char kKiteVersion[] = "{version_of(kite, channel)}";\n'
        f'inline constexpr char kKiteReleaseList[] = "{releases}";\n\n'
        "}  // namespace kite\n\n#endif  // CHROME_BROWSER_KITE_KITE_VERSION_H_\n"
    )
    if not header.is_file() or features.read(header) != text:
        features.write(header, text)


def start_updates(src):
    main = src / "chrome/browser/chrome_browser_main.cc"
    features.add_include(main, "chrome/browser/kite/vpn_service.h", "chrome/browser/kite/update_service.h")
    started = "  kite::VpnService::Get().Start();\n"
    features.replace_once(main, started, started + "  kite::UpdateService::Get().Start();\n")
    prefs = src / "chrome/browser/prefs/browser_prefs.cc"
    features.add_include(prefs, "chrome/browser/kite/vpn_service.h", "chrome/browser/kite/update_service.h")
    registered = "  kite::VpnService::RegisterPrefs(registry);\n"
    features.replace_once(prefs, registered, registered + "  kite::UpdateService::RegisterPrefs(registry);\n")


def hide_sidebar(src):
    header = src / f"{REGION}.h"
    features.add_include(header, "chrome/browser/ui/views/tabs/vertical/vertical_tab_strip_expand_on_hover_lock.h", "components/prefs/pref_change_registrar.h")
    features.replace_once(header, WATCHED, WATCHED + MOTION)
    features.replace_once(
        header,
        CONTROLLER,
        MEMBERS + CONTROLLER,
    )
    source = src / f"{REGION}.cc"
    features.add_include(source, "chrome/browser/ui/views/frame/vertical_tab_strip_region_view.h", "chrome/browser/profiles/profile.h")
    features.add_include(source, "chrome/browser/profiles/profile.h", "components/prefs/pref_service.h")
    features.replace_once(source, SHADOW_HEIGHT, HIDDEN_WIDTH + "\n" + SHADOW_HEIGHT)
    features.replace_once(source, MINIMUM_SIZE, RESTING_WIDTH + MINIMUM_SIZE)
    features.replace_once(source, RESTING, RESTING.replace("tabs::kVerticalTabStripCollapsedWidth", "RestingWidth()"))
    features.replace_once(source, GROWING, "      std::max(0, target_collapse_state_.uncollapsed_width - RestingWidth());\n")
    features.replace_once(source, GROWN, "  size.set_width(RestingWidth() +\n")
    features.replace_once(source, DELEGATE_SET, WATCH_SETTING + DELEGATE_SET)


def apply_android(src, kite):
    write_version(src, kite)
    start_updates(src)
    manifest = src / "chrome/android/java/AndroidManifest.xml"
    features.replace_once(manifest, INSTALL_PERMISSION, INSTALL_PERMISSION + QUIET_UPDATES)


def apply(src, kite):
    write_version(src, kite)
    start_updates(src)
    hide_sidebar(src)
