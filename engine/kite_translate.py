import kite_features as features

CORE = "components/translate/core/browser"

SCRAMBLED = "translate.9oo91eapis.qjz9zk"
GOOGLE = "translate.googleapis.com"
ADDRESSES = (f"{CORE}/translate_script.cc", "components/translate/core/common/translate_util.cc")

SWITCH_NEEDED = """  const base::CommandLine& command_line = *base::CommandLine::ForCurrentProcess();
  if (!command_line.HasSwitch(translate::switches::kTranslateScriptURL) ||
      (!ignore_missing_key_for_testing_ && !::google_apis::HasAPIKeyConfigured())) {
"""
KEY_NEEDED = """  if (!ignore_missing_key_for_testing_ &&
      !::google_apis::HasAPIKeyConfigured()) {
    // Without an API key, translate won't work, so don't offer to translate in
"""

SCRIPT_ORIGIN = """    const base::CommandLine& command_line = *base::CommandLine::ForCurrentProcess();
    if (command_line.HasSwitch(translate::switches::kTranslateScriptURL)) {
      base::StringAppendF(&data_, "var securityOrigin = '%s';\\n",
                          security_origin.spec().c_str());
    } else {
      base::StringAppendF(&data_, "var securityOrigin = '';\\n");
    }
"""
KITE_SCRIPT_ORIGIN = """    base::StringAppendF(&data_, "var securityOrigin = '%s';\\n",
                        security_origin.spec().c_str());
"""

MENU_SWITCH = "   if (base::CommandLine::ForCurrentProcess()->HasSwitch(translate::switches::kTranslateScriptURL))\n    AppendTranslateItem();\n"
MENU_CHOICE = """    if (GetPrefs(browser_context_)
            ->GetBoolean(translate::prefs::kOfferTranslateEnabled)) {
      AppendTranslateItem();
    }
"""

PREFS_INCLUDED = '#include "components/translate/core/browser/translate_prefs.h"\n'
PREF_NAMES_INCLUDED = '#include "components/translate/core/browser/translate_pref_names.h"\n'

ALWAYS_TARGET = """  std::string always_translate_target =
      GetAutoTargetLanguage(page_language_code, translate_prefs);
"""
AUTOMATIC_TARGET = """  if (always_translate_target.empty() &&
      translate_prefs->TranslatesAutomatically()) {
    always_translate_target = GetTargetLanguage(
        translate_prefs, language_model_, page_language_code);
  }
"""
OFFER_DECLARED = "  bool IsOfferTranslateEnabled() const;\n"
OFFER_DEFINED = "bool TranslatePrefs::IsOfferTranslateEnabled() const {\n"
AUTOMATIC_DEFINED = """bool TranslatePrefs::TranslatesAutomatically() const {
  return prefs_->GetBoolean("kite.translate_automatically");
}

"""
PREFS_REGISTERED = "  registry->RegisterListPref(kPrefNeverPromptSitesDeprecated);\n"


def apply(src):
    for name in ADDRESSES:
        text = features.read(src / name).replace(SCRAMBLED, GOOGLE)
        if GOOGLE not in text:
            raise features.FeatureError(f"{name} changed; the translation address is gone")
        features.write(src / name, text)
    manager = src / CORE / "translate_manager.cc"
    text = features.read(manager).replace(SWITCH_NEEDED, KEY_NEEDED.split("    //")[0])
    if KEY_NEEDED not in text:
        raise features.FeatureError("the check for translating without a key changed")
    features.write(manager, text)
    features.replace_once(
        manager,
        "bool TranslateManager::ignore_missing_key_for_testing_ = false;\n",
        "bool TranslateManager::ignore_missing_key_for_testing_ = true;\n",
    )
    features.replace_once(manager, ALWAYS_TARGET, ALWAYS_TARGET + AUTOMATIC_TARGET)
    script = src / CORE / "translate_script.cc"
    text = features.read(script).replace(SCRIPT_ORIGIN, KITE_SCRIPT_ORIGIN)
    if KITE_SCRIPT_ORIGIN not in text:
        raise features.FeatureError("the translation script's origin check changed")
    features.write(script, text)
    prefs = src / CORE / "translate_prefs.cc"
    features.replace_once(src / CORE / "translate_prefs.h", OFFER_DECLARED, OFFER_DECLARED + "  bool TranslatesAutomatically() const;\n")
    features.replace_once(prefs, OFFER_DEFINED, AUTOMATIC_DEFINED + OFFER_DEFINED)
    features.replace_once(
        prefs,
        PREFS_REGISTERED,
        PREFS_REGISTERED + '  registry->RegisterBooleanPref("kite.translate_automatically", false);\n',
    )
    menu = src / "chrome/browser/renderer_context_menu/render_view_context_menu.cc"
    features.replace_once(menu, MENU_SWITCH, MENU_CHOICE)
    features.replace_once(menu, PREFS_INCLUDED, PREF_NAMES_INCLUDED + PREFS_INCLUDED)
