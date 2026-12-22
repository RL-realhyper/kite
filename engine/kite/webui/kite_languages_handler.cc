#include "chrome/browser/ui/webui/kite/kite_languages_handler.h"

#include <algorithm>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "base/functional/bind.h"
#include "base/i18n/language_tag.h"
#include "base/i18n/tag_converters.h"
#include "base/strings/utf_string_conversions.h"
#include "build/build_config.h"
#include "chrome/browser/browser_process.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/spellchecker/spellcheck_custom_dictionary.h"
#include "chrome/browser/spellchecker/spellcheck_factory.h"
#include "chrome/browser/spellchecker/spellcheck_service.h"
#include "components/language/core/browser/language_prefs.h"
#include "components/language/core/browser/pref_names.h"
#include "components/prefs/pref_service.h"
#include "components/prefs/scoped_user_pref_update.h"
#include "content/public/browser/web_ui.h"
#include "ui/base/l10n/l10n_util.h"

#if !BUILDFLAG(IS_MAC)
#include "chrome/browser/spellchecker/spellcheck_hunspell_dictionary.h"
#include "components/spellcheck/browser/pref_names.h"
#endif

namespace {

constexpr size_t kMostLanguages = 40;

base::DictValue Describe(std::string_view code, const std::string& shown_in) {
  base::DictValue language;
  language.Set("code", code);
  language.Set("name", base::UTF16ToUTF8(l10n_util::GetDisplayNameForLocale(
                           code, shown_in, /*is_for_ui=*/false)));
  language.Set("own", base::UTF16ToUTF8(l10n_util::GetDisplayNameForLocale(
                          code, code, /*is_for_ui=*/false)));
  return language;
}

SpellcheckCustomDictionary* WordsOf(Profile* profile) {
  SpellcheckService* service = SpellcheckServiceFactory::GetForContext(profile);
  return service ? service->GetCustomDictionary() : nullptr;
}

#if !BUILDFLAG(IS_MAC)
bool HasNoDictionary(Profile* profile, const std::string& language) {
  SpellcheckService* service = SpellcheckServiceFactory::GetForContext(profile);
  if (!service) {
    return false;
  }
  for (const auto& dictionary : service->GetHunspellDictionaries()) {
    if (dictionary->GetLanguage() == language) {
      return !dictionary->IsReady();
    }
  }
  return false;
}
#endif

bool ReadsUserList(const base::ListValue& args) {
  return args.size() == 2 && args[1].is_list() && !args[1].GetList().empty() &&
         args[1].GetList().size() <= kMostLanguages;
}

}  // namespace

KiteLanguagesHandler::KiteLanguagesHandler() = default;

KiteLanguagesHandler::~KiteLanguagesHandler() = default;

Profile* KiteLanguagesHandler::profile() {
  return Profile::FromWebUI(web_ui());
}

void KiteLanguagesHandler::RegisterMessages() {
  const auto on = [this](const char* name,
                         void (KiteLanguagesHandler::*handle)(
                             const base::ListValue&)) {
    web_ui()->RegisterMessageCallback(
        name, base::BindRepeating(handle, base::Unretained(this)));
  };
  on("kiteGetLanguages", &KiteLanguagesHandler::HandleGet);
  on("kiteSetReadLanguages", &KiteLanguagesHandler::HandleSetRead);
  on("kiteSetKiteLanguage", &KiteLanguagesHandler::HandleSetKite);
  on("kiteSetSpelling", &KiteLanguagesHandler::HandleSetSpelling);
  on("kiteSetSpellingWord", &KiteLanguagesHandler::HandleSetWord);
}

base::DictValue KiteLanguagesHandler::Snapshot() {
  const std::string running = g_browser_process->GetApplicationLocale();
  base::DictValue result;

  base::ListValue all;
  for (const std::string& code :
       l10n_util::GetAcceptLanguagesForLocale(running)) {
    all.Append(Describe(code, running));
  }
  result.Set("all", std::move(all));

  base::ListValue read;
  for (const base::i18n::LanguageTag& tag :
       language::LanguagePrefs(profile()->GetPrefs())
           .GetUserSelectedLanguagesList()) {
    read.Append(tag.tag_string());
  }
  result.Set("read", std::move(read));
  result.Set("running", running);

#if BUILDFLAG(IS_WIN)
  const std::string chosen = g_browser_process->local_state()->GetString(
      language::prefs::kApplicationLocale);
  result.Set("chosen", chosen.empty() ? running : chosen);
  base::ListValue kite;
  for (const std::string& code : l10n_util::GetUserFacingUILocaleList()) {
    kite.Append(code);
  }
  result.Set("kite", std::move(kite));
#endif

#if !BUILDFLAG(IS_MAC)
  std::vector<SpellcheckService::Dictionary> dictionaries;
  SpellcheckService::GetDictionaries(profile(), &dictionaries);
  base::ListValue spelling;
  for (const SpellcheckService::Dictionary& dictionary : dictionaries) {
    base::DictValue entry = Describe(dictionary.language, running);
    entry.Set("on", dictionary.used_for_spellcheck);
    entry.Set("missing", dictionary.used_for_spellcheck &&
                             HasNoDictionary(profile(), dictionary.language));
    spelling.Append(std::move(entry));
  }
  result.Set("spelling", std::move(spelling));
#endif

  base::ListValue words;
  if (SpellcheckCustomDictionary* dictionary = WordsOf(profile())) {
    for (const std::string& word : dictionary->GetWords()) {
      words.Append(word);
    }
  }
  result.Set("words", std::move(words));
  return result;
}

void KiteLanguagesHandler::HandleGet(const base::ListValue& args) {
  if (args.size() != 1 || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteLanguagesHandler::HandleSetRead(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  std::vector<base::i18n::LanguageTag> languages;
  if (ReadsUserList(args)) {
    for (const base::Value& code : args[1].GetList()) {
      std::optional<base::i18n::LanguageTag> tag;
      if (code.is_string() &&
          l10n_util::IsPossibleAcceptLanguage(code.GetString())) {
        tag = base::i18n::GetLanguageTagFromString(code.GetString());
      }
      if (tag && !std::ranges::contains(languages, *tag)) {
        languages.push_back(*tag);
      }
    }
  }
  if (languages.empty()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  language::LanguagePrefs(profile()->GetPrefs())
      .SetUserSelectedLanguagesList(languages);
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteLanguagesHandler::HandleSetKite(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
#if BUILDFLAG(IS_WIN)
  if (args.size() == 2 && args[1].is_string() &&
      l10n_util::IsUserFacingUILocale(args[1].GetString())) {
    g_browser_process->local_state()->SetString(
        language::prefs::kApplicationLocale, args[1].GetString());
    ResolveJavascriptCallback(args[0], Snapshot());
    return;
  }
#endif
  RejectJavascriptCallback(args[0], base::Value("refused"));
}

void KiteLanguagesHandler::HandleSetSpelling(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
#if !BUILDFLAG(IS_MAC)
  std::vector<SpellcheckService::Dictionary> dictionaries;
  SpellcheckService::GetDictionaries(profile(), &dictionaries);
  if (args.size() == 3 && args[1].is_string() && args[2].is_bool() &&
      std::ranges::contains(dictionaries, args[1].GetString(),
                            &SpellcheckService::Dictionary::language)) {
    {
      ScopedListPrefUpdate chosen(profile()->GetPrefs(),
                                  spellcheck::prefs::kSpellCheckDictionaries);
      chosen->EraseValue(args[1]);
      if (args[2].GetBool()) {
        chosen->Append(args[1].Clone());
      }
    }
    ResolveJavascriptCallback(args[0], Snapshot());
    return;
  }
#endif
  RejectJavascriptCallback(args[0], base::Value("refused"));
}

void KiteLanguagesHandler::HandleSetWord(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  SpellcheckCustomDictionary* dictionary = WordsOf(profile());
  if (!dictionary || args.size() != 3 || !args[1].is_string() ||
      !args[2].is_bool()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  if (args[2].GetBool()) {
    dictionary->AddWord(args[1].GetString());
  } else {
    dictionary->RemoveWord(args[1].GetString());
  }
  ResolveJavascriptCallback(args[0], Snapshot());
}
