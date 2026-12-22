import kite_features as features

ENTRY_IDS = "chrome/browser/ui/side_panel/side_panel_entry_id.h"
PINNING = "chrome/browser/ui/views/side_panel/side_panel_toolbar_pinning_controller.cc"
COMMANDS = "chrome/browser/ui/browser_commands.cc"

CAPTURE = """  sharing_hub::ScreenshotCapturedBubbleController* controller =
      sharing_hub::ScreenshotCapturedBubbleController::Get(web_contents);
  controller->Capture(browser);
"""
KITE_CAPTURE = "  kite::ScreenshotTool::Start(web_contents);\n"

LAST_ENTRY = '  V(kSidePanelDev, std::nullopt, "SidePanelDev")'
KITE_ENTRY = '  V(kKite, std::nullopt, "Kite")                                              \\\n'

SHOWN_IN_TOOLBAR = """bool SidePanelToolbarPinningController::ShouldShowActiveInToolbar(
    const SidePanelEntry* entry) {
"""
KITE_NOT_SHOWN = """  if (entry && entry->key().id() == SidePanelEntryId::kKite) {
    return false;
  }
"""
ACTIVE_STATE = """void SidePanelToolbarPinningController::UpdateActiveState(
    SidePanelEntryKey key,
    bool show_active_in_toolbar) {
"""
KITE_HAS_NO_STATE = """  if (key.id() == SidePanelEntryId::kKite) {
    return;
  }
"""

SHORTCUT_BEFORE = "    {ui::VKEY_H, ui::EF_CONTROL_DOWN, IDC_SHOW_HISTORY},\n"
SHORTCUTS = """    {ui::VKEY_S, ui::EF_CONTROL_DOWN | ui::EF_SHIFT_DOWN,
     IDC_SHARING_HUB_SCREENSHOT},
    {ui::VKEY_E, ui::EF_CONTROL_DOWN | ui::EF_SHIFT_DOWN, IDC_KITE_SCRATCHPAD},
"""

SHORTCUT_PRESSED = "  UpdateAcceleratorMetrics(accelerator, command_id);\n"
PANEL_SHORTCUT = """  if (kite::RunPanelCommand(browser_.get(), command_id)) {
    return true;
  }
"""


def add_panel(src):
    features.replace_once(src / ENTRY_IDS, LAST_ENTRY, KITE_ENTRY + LAST_ENTRY)
    pinning = src / PINNING
    features.replace_once(pinning, SHOWN_IN_TOOLBAR, SHOWN_IN_TOOLBAR + KITE_NOT_SHOWN)
    features.replace_once(pinning, ACTIVE_STATE, ACTIVE_STATE + KITE_HAS_NO_STATE)


def add_screenshots(src):
    features.replace_once(
        src / "chrome/browser/sharing_hub/sharing_hub_features.cc",
        "BASE_FEATURE(kDesktopScreenshots, base::FEATURE_DISABLED_BY_DEFAULT);",
        "BASE_FEATURE(kDesktopScreenshots, base::FEATURE_ENABLED_BY_DEFAULT);",
    )
    commands = src / COMMANDS
    features.replace_once(commands, CAPTURE, KITE_CAPTURE)
    features.add_include(commands, "chrome/browser/feedback/show_feedback_page.h", "chrome/browser/kite/screenshot_tool.h")


def add_shortcuts(src):
    features.replace_once(
        src / "chrome/browser/ui/accelerator_table.cc", SHORTCUT_BEFORE, SHORTCUT_BEFORE + SHORTCUTS
    )
    window = src / "chrome/browser/ui/views/frame/browser_view.cc"
    features.replace_once(window, SHORTCUT_PRESSED, PANEL_SHORTCUT + SHORTCUT_PRESSED)
    features.add_include(window, "chrome/browser/ui/views/frame/browser_view.h", "chrome/browser/kite/kite_panel.h")


def apply(src):
    add_panel(src)
    add_screenshots(src)
    add_shortcuts(src)
