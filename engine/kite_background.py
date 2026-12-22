import kite_features as features

MANAGER = "chrome/browser/background/extensions/background_mode_manager.cc"
AUTO_LAUNCH = "chrome/installer/util/auto_launch_util.cc"
SIGN_IN = "kite.open_at_sign_in"

REGISTER = "  registry->RegisterBooleanPref(prefs::kBackgroundModeEnabled, {});\n"

WATCH = """            &BackgroundModeManager::OnBackgroundModeEnabledPrefChanged,
            base::Unretained(this)));
"""

WATCH_SIGN_IN = f"""    pref_registrar_.Add(
        "{SIGN_IN}",
        base::BindRepeating(
            &BackgroundModeManager::OnBackgroundModeEnabledPrefChanged,
            base::Unretained(this)));
"""

PROFILE_STAYS = """  return applications_->HasPersistentBackgroundApps() ||
         manager_->keep_alive_for_test_;
"""

KITE_PROFILE_STAYS = """  return applications_->HasPersistentBackgroundApps() ||
         manager_->IsBackgroundModePrefEnabled() ||
         manager_->keep_alive_for_test_;
"""

ONLY_FOR_APPS = """  return IsBackgroundModePrefEnabled() &&
         (HasAnyBackgroundClient() || keep_alive_for_test_);
"""

STARTS_WITH_SYSTEM = "  return ShouldBeInBackgroundMode() && HasPersistentBackgroundClient();\n"

KITE_STARTS_WITH_SYSTEM = f"""  return ShouldBeInBackgroundMode() &&
         g_browser_process->local_state()->GetBoolean("{SIGN_IN}");
"""

NO_APPS = """  } else {
    // When there are no background clients, we want to display just a label
"""

KITE_NO_APPS = """  } else if (containing_menu) {
    // When there are no background clients, we want to display just a label
"""

SOME_PROFILE = "    CHECK(profiles_using_background_mode > 0 || keep_alive_for_test_,\n"

KITE_SOME_PROFILE = """    CHECK(profiles_using_background_mode > 0 || keep_alive_for_test_ ||
              IsBackgroundModePrefEnabled(),
"""

FIRST_ITEM = "  menu->AddItem(IDC_ABOUT, l10n_util::GetStringUTF16(IDS_ABOUT));\n"

KITE_FIRST_ITEMS = """  menu->AddItemWithStringId(IDC_NEW_WINDOW, IDS_NEW_WINDOW);
  menu->AddItemWithStringId(IDC_NEW_INCOGNITO_WINDOW,
                            IDS_NEW_INCOGNITO_WINDOW);
  menu->AddSeparator(ui::NORMAL_SEPARATOR);
"""

RUN_ABOUT = """  switch (command_id) {
    case IDC_ABOUT:
"""

KITE_RUN = """  switch (command_id) {
    case IDC_NEW_WINDOW:
    case IDC_NEW_INCOGNITO_WINDOW: {
      Profile* profile = g_browser_process->profile_manager()
                             ->GetLastUsedProfileAllowedByPolicy();
      if (!bmd || !profile) {
        ProfilePicker::Show(ProfilePicker::Params::FromEntryPoint(
            ProfilePicker::EntryPoint::kBackgroundModeManager));
      } else if (command_id == IDC_NEW_WINDOW) {
        chrome::OpenEmptyWindow(profile);
      } else {
        chrome::NewIncognitoWindow(profile);
      }
      break;
    }
    case IDC_ABOUT:
"""


def stay_open(src):
    path = src / MANAGER
    text = features.read(path)
    if SIGN_IN in text:
        return
    registered = next((REGISTER.format(value) for value in ("true", "false") if REGISTER.format(value) in text), None)
    if registered is None:
        raise features.FeatureError(f"the background setting is registered differently in {path}")
    edits = (
        (registered, REGISTER.format("false") + f'  registry->RegisterBooleanPref("{SIGN_IN}", false);\n'),
        (WATCH, WATCH + WATCH_SIGN_IN),
        (PROFILE_STAYS, KITE_PROFILE_STAYS),
        (ONLY_FOR_APPS, "  return IsBackgroundModePrefEnabled() || keep_alive_for_test_;\n"),
        (STARTS_WITH_SYSTEM, KITE_STARTS_WITH_SYSTEM),
        (NO_APPS, KITE_NO_APPS),
        (SOME_PROFILE, KITE_SOME_PROFILE),
        (FIRST_ITEM, KITE_FIRST_ITEMS + FIRST_ITEM),
        (RUN_ABOUT, KITE_RUN),
    )
    for old, new in edits:
        if text.count(old) != 1:
            raise features.FeatureError(f"expected once in {path}: {old.strip()[:70]}")
        text = text.replace(old, new)
    features.write(path, text)


def apply(src):
    stay_open(src)
    features.replace_once(src / AUTO_LAUNCH, 'L"GoogleChromeAutoLaunch"', 'L"KiteAutoLaunch"')
