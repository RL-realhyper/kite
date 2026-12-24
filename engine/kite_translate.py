import base64
import json

import kite_features as features

CORE = "components/translate/core/browser"
DRIVER = "components/translate/content/browser/content_translate_driver"

SWITCH_NEEDED = """  const base::CommandLine& command_line = *base::CommandLine::ForCurrentProcess();
  if (!command_line.HasSwitch(translate::switches::kTranslateScriptURL) ||
      (!ignore_missing_key_for_testing_ && !::google_apis::HasAPIKeyConfigured())) {
"""
KEY_NEEDED = """  if (!ignore_missing_key_for_testing_ &&
      !::google_apis::HasAPIKeyConfigured()) {
    // Without an API key, translate won't work, so don't offer to translate in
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
BUBBLE_EDITS = [
    [
        "chrome/browser/ui/views/translate/translate_bubble_view.cc",
        "  const int language_icon_id = IDR_TRANSLATE_BUBBLE_ICON;\n"
        "  std::unique_ptr<views::ImageView> language_icon =\n"
        "      std::make_unique<views::ImageView>();\n"
        "  language_icon->SetImage(ui::ImageModel::FromResourceId(language_icon_id));\n",
        "  std::unique_ptr<views::ImageView> language_icon =\n"
        "      std::make_unique<views::ImageView>();\n"
        "  language_icon->SetImage(\n"
        "      ui::ImageModel::FromVectorIcon(kGTranslateIcon, ui::kColorAccent, 20));\n",
    ],
    [
        "chrome/browser/ui/page_info/chrome_page_info_delegate.cc",
        "          GURL(chrome::kPageInfoHelpCenterURL),\n",
        '          GURL("https://getkite.pages.dev/docs/errors"),\n',
    ],
]

OFFER_DECLARED = "  bool IsOfferTranslateEnabled() const;\n"
OFFER_DEFINED = "bool TranslatePrefs::IsOfferTranslateEnabled() const {\n"
AUTOMATIC_DEFINED = """bool TranslatePrefs::TranslatesAutomatically() const {
  return prefs_->GetBoolean("kite.translate_automatically");
}

"""
PREFS_REGISTERED = "  registry->RegisterListPref(kPrefNeverPromptSitesDeprecated);\n"


FETCH_SCRIPT = """  TranslateScript* script = TranslateDownloadManager::GetInstance()->script();
  DCHECK(script != nullptr);

  script->ClearIfDataRegionChanged(translate_client_->GetPrefs());

  const std::string& script_data = script->data();
  if (!script_data.empty()) {
    DoTranslatePage(script_data, source_lang, target_lang);
    return;
  }

  // The script is not available yet.  Queue that request and query for the
  // script.  Once it is downloaded we'll do the translate.
  TranslateScript::RequestCallback callback = base::BindOnce(
      &TranslateManager::OnTranslateScriptFetchComplete, GetWeakPtr(),
      std::string(source_lang), std::string(target_lang));

  script->Request(std::move(callback), translate_driver_->IsIncognito(),
                  translate_client_->GetPrefs());
}
"""
TRANSLATE_HERE = "  DoTranslatePage(std::string_view(), source_lang, target_lang);\n}\n"

DRIVER_PUBLIC = "  // TranslateDriver methods.\n  void OnIsPageTranslatedChanged() override;\n"
DRIVER_KITE = """  using KiteTranslate = base::RepeatingCallback<void(
      content::WebContents*,
      const std::string&,
      const std::string&,
      base::OnceCallback<void(TranslateErrors)>)>;
  using KiteRevert = base::RepeatingCallback<void(content::WebContents*)>;
  static void SetKiteTranslator(KiteTranslate translate, KiteRevert revert);

"""
DRIVER_PRIVATE = "  void OnPageAway(int page_seq_no);\n"
DRIVER_DONE = """  void OnKiteTranslated(int page_seq_no,
                        const std::string& source_lang,
                        const std::string& target_lang,
                        TranslateErrors error);
"""
TRANSLATE_PAGE = """void ContentTranslateDriver::TranslatePage(int page_seq_no,
                                           std::string_view translate_script,
                                           std::string_view source_lang,
                                           std::string_view target_lang) {
"""
KITE_DRIVER = """namespace {

ContentTranslateDriver::KiteTranslate& KiteTranslator() {
  static base::NoDestructor<ContentTranslateDriver::KiteTranslate> translate;
  return *translate;
}

ContentTranslateDriver::KiteRevert& KiteReverter() {
  static base::NoDestructor<ContentTranslateDriver::KiteRevert> revert;
  return *revert;
}

}  // namespace

void ContentTranslateDriver::SetKiteTranslator(KiteTranslate translate,
                                               KiteRevert revert) {
  KiteTranslator() = std::move(translate);
  KiteReverter() = std::move(revert);
}

void ContentTranslateDriver::OnKiteTranslated(int page_seq_no,
                                              const std::string& source_lang,
                                              const std::string& target_lang,
                                              TranslateErrors error) {
  if (page_seq_no == active_page_seq_no_) {
    OnPageTranslated(false, source_lang, target_lang, error);
  }
}

"""
TRANSLATE_WITH_KITE = """  if (KiteTranslator()) {
    KiteTranslator().Run(
        web_contents(), std::string(source_lang), std::string(target_lang),
        base::BindOnce(&ContentTranslateDriver::OnKiteTranslated,
                       weak_pointer_factory_.GetWeakPtr(), page_seq_no,
                       std::string(source_lang), std::string(target_lang)));
    return;
  }
"""
REVERT_PAGE = "void ContentTranslateDriver::RevertTranslation(int page_seq_no) {\n"
REVERT_WITH_KITE = """  if (KiteReverter()) {
    KiteReverter().Run(web_contents());
    return;
  }
"""

LIST_MADE = "      language_list_fetcher_(std::move(fetcher)) {}\n"
LIST_CUT = """      language_list_fetcher_(nullptr) {
  base::EraseIf(supported_languages_, [](const LanguageTag& tag) {
    return !std::ranges::contains(kKiteLanguages, tag.tag_string());
  });
}
"""
LIST_START = "// Constant URL string to fetch server supporting language list.\n"

CHROMIUM_NAMES = {"zh-Hans": "zh-CN", "zh-Hant": "zh-TW", "nb": "no", "tl": "fil"}


def write_models(src, kite):
    models = json.loads(features.read(kite / "engine/translator/models.json"))
    rows = "".join(
        f'    {{"{model["from"]}", "{model["to"]}", "{model["name"]}", {model["size"]},\n     "{base64.b64decode(model["sha256"]).hex()}"}},\n'
        for model in models
    )
    features.write(
        src / "chrome/browser/kite/translator_models.h",
        "#ifndef CHROME_BROWSER_KITE_TRANSLATOR_MODELS_H_\n#define CHROME_BROWSER_KITE_TRANSLATOR_MODELS_H_\n\n"
        '#include "chrome/browser/kite/translator_service.h"\n\nnamespace kite {\n\n'
        "inline constexpr TranslatorModel kTranslatorModels[] = {\n" + rows + "};\n\n}  // namespace kite\n\n"
        "#endif  // CHROME_BROWSER_KITE_TRANSLATOR_MODELS_H_\n",
    )
    script = features.read(kite / "engine/translator/page.js")
    features.write(
        src / "chrome/browser/kite/translator_page_script.h",
        "#ifndef CHROME_BROWSER_KITE_TRANSLATOR_PAGE_SCRIPT_H_\n#define CHROME_BROWSER_KITE_TRANSLATOR_PAGE_SCRIPT_H_\n\n"
        f'namespace kite {{\n\ninline constexpr char kTranslatorPageScript[] = R"KITE({script})KITE";\n\n}}  // namespace kite\n\n'
        "#endif  // CHROME_BROWSER_KITE_TRANSLATOR_PAGE_SCRIPT_H_\n",
    )
    languages = {"en"} | {model["to"] for model in models if any(other["from"] == model["to"] for other in models)}
    return sorted(languages | {CHROMIUM_NAMES[language] for language in languages & CHROMIUM_NAMES.keys()})


def keep_languages(src, languages):
    path = src / CORE / "translate_language_list.cc"
    names = "".join(f'    "{language}",\n' for language in languages)
    features.replace_once(
        path, LIST_START, f"constexpr std::string_view kKiteLanguages[] = {{\n{names}}};\n\n" + LIST_START
    )
    features.replace_once(path, LIST_MADE, LIST_CUT)


STARTED = {
    False: ("chrome/browser/kite/update_service.h", "  kite::UpdateService::Get().Start();\n"),
    True: ("chrome/browser/kite/android_bridge.h", "  kite::StartAndroidBridge();\n"),
}


def translate_here(src, android):
    features.replace_once(src / CORE / "translate_manager.cc", FETCH_SCRIPT, TRANSLATE_HERE)
    header = src / f"{DRIVER}.h"
    features.replace_once(header, DRIVER_PUBLIC, DRIVER_KITE + DRIVER_PUBLIC)
    features.replace_once(header, DRIVER_PRIVATE, DRIVER_DONE + DRIVER_PRIVATE)
    code = src / f"{DRIVER}.cc"
    features.add_include(code, "base/logging.h", "base/no_destructor.h")
    features.replace_once(code, TRANSLATE_PAGE, KITE_DRIVER + TRANSLATE_PAGE + TRANSLATE_WITH_KITE)
    features.replace_once(code, REVERT_PAGE, REVERT_PAGE + REVERT_WITH_KITE)
    main = src / "chrome/browser/chrome_browser_main.cc"
    neighbour, started = STARTED[android]
    features.add_include(main, neighbour, "chrome/browser/kite/page_translator.h")
    features.replace_once(main, started, started + "  kite::PageTranslator::Install();\n")


def apply(src, kite, android=False):
    keep_languages(src, write_models(src, kite))
    translate_here(src, android)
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
    prefs = src / CORE / "translate_prefs.cc"
    features.replace_once(src / CORE / "translate_prefs.h", OFFER_DECLARED, OFFER_DECLARED + "  bool TranslatesAutomatically() const;\n")
    features.replace_once(prefs, OFFER_DEFINED, AUTOMATIC_DEFINED + OFFER_DEFINED)
    features.replace_once(
        prefs,
        PREFS_REGISTERED,
        PREFS_REGISTERED + '  registry->RegisterBooleanPref("kite.translate_automatically", false);\n',
    )
    if android:
        return
    for path, before, after in BUBBLE_EDITS:
        features.replace_once(src / path, before, after)
    menu = src / "chrome/browser/renderer_context_menu/render_view_context_menu.cc"
    features.replace_once(menu, MENU_SWITCH, MENU_CHOICE)
    features.replace_once(menu, PREFS_INCLUDED, PREF_NAMES_INCLUDED + PREFS_INCLUDED)
