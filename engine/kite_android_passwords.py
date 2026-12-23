import kite_features as features

STORE = "components/password_manager/core/browser/password_store"
FACTORIES = "chrome/browser/password_manager/factories"
LAUNCHER = "chrome/android/java/src/org/chromium/chrome/browser/password_manager/PasswordManagerLauncher.java"

STORE_SOURCES = """      "password_data_type_controller_delegate_android.cc",
      "password_data_type_controller_delegate_android.h",
"""
KITE_STORE_SOURCES = """      "insecure_credentials_table.cc",
      "insecure_credentials_table.h",
      "login_database.cc",
      "login_database.h",
      "login_database_async_helper.cc",
      "login_database_async_helper.h",
      "login_database_posix.cc",
      "password_notes_table.cc",
      "password_notes_table.h",
      "password_store_built_in_backend.cc",
      "password_store_built_in_backend.h",
      "statistics_table.cc",
      "statistics_table.h",
"""

GUARD = "#if !BUILDFLAG(IS_ANDROID)\n"
GUARD_END = "#endif  // !BUILDFLAG(IS_ANDROID)\n"
DATABASE_INCLUDE = f'#include "{STORE}/login_database.h"\n'
MADE_FOR_DESKTOP = """// Creates a LoginDatabase. Looks in |db_directory| for the database file.
// Does not call LoginDatabase::Init() -- to avoid UI jank, that needs to be
// called by PasswordStore::Init() on the background thread.
std::unique_ptr<LoginDatabase> CreateLoginDatabase(
    password_manager::IsAccountStore is_account_store,
    const base::FilePath& db_directory,
    PrefService* prefs);
"""
POLICY_STARTS = "LoginDatabase::DeletingUndecryptablePasswordsEnabled GetPolicyFromPrefs(\n"
POLICY_ENDS = """  return LoginDatabase::DeletingUndecryptablePasswordsEnabled(true);
#endif
}
"""
CREATE_STARTS = "std::unique_ptr<LoginDatabase> CreateLoginDatabase(\n"
CREATE_ENDS = """                                         GetPolicyFromPrefs(prefs));
}
"""

EMPTY_BACKEND = "    return std::make_unique<password_manager::PasswordStoreEmptyBackend>();\n"
KITE_BACKEND = """    if (!is_account_store) {
      return std::make_unique<password_manager::PasswordStoreBuiltInBackend>(
          password_manager::CreateLoginDatabase(is_account_store,
                                                login_db_directory, prefs),
          syncer::WipeModelUponSyncDisabledBehavior::kNever, prefs,
          os_crypt_async, nullptr);
    }
"""
EMPTY_BACKEND_INCLUDE = '#include "chrome/browser/password_manager/android/password_store_empty_backend.h"\n'
KITE_BACKEND_INCLUDES = f"""{DATABASE_INCLUDE}#include "{STORE}/password_store_built_in_backend.h"
"""

NO_SETTINGS = """  }
  return nullptr;
#else
"""
KITE_SETTINGS = """  }
  return std::make_unique<password_manager::PasswordManagerSettingsServiceImpl>(
      profile->GetPrefs());
#else
"""

POSIX_KEY_INCLUDE = """#if BUILDFLAG(IS_POSIX) && !BUILDFLAG(IS_MAC)
#include "components/os_crypt/async/browser/posix_key_provider.h"
#endif
"""
KITE_KEY_INCLUDE = """
#if BUILDFLAG(IS_ANDROID)
#include "chrome/browser/kite/keystore_key_provider.h"
#endif
"""
POSIX_KEY = """      /*precedence=*/5u, std::make_unique<os_crypt_async::PosixKeyProvider>());
#endif  // BUILDFLAG(IS_POSIX) && !BUILDFLAG(IS_MAC) && !BUILDFLAG(IS_LINUX)
"""
KITE_KEY = """
#if BUILDFLAG(IS_ANDROID)
  providers.emplace_back(
      10u, std::make_unique<kite::KeystoreKeyProvider>(local_state()));
#endif
"""

UPDATE_PREFS = "  kite::UpdateService::RegisterPrefs(registry);\n"

OPEN_STARTS = "        assert profile != null;\n        Profile originalProfile = profile.getOriginalProfile();\n"
OPEN_ENDS = "                        new SettingsCustomTabLauncherImpl());\n"
OPEN_KITE = "        KitePages.openSavedPasswords();\n"
UNUSED_IMPORTS = (
    "import static org.chromium.build.NullUtil.assumeNonNull;\n",
    "import org.chromium.chrome.browser.settings.SettingsCustomTabLauncherImpl;\n",
    "import org.chromium.chrome.browser.sync.SyncServiceFactory;\n",
    "import org.chromium.components.signin.base.CoreAccountInfo;\n",
    "import org.chromium.components.sync.SyncService;\n",
)
PROFILE_IMPORT = "import org.chromium.chrome.browser.profiles.Profile;\n"
PAGES_IMPORT = "import org.chromium.chrome.browser.kite.KitePages;\n"


def between(text, start, end, path):
    if text.count(start) != 1 or text.count(end) != 1:
        raise features.FeatureError(f"{path} changed; review the saved passwords on Android")
    return text.index(start), text.index(end) + len(end)


def without_guard(text, start, end, path):
    first, last = between(text, start, end, path)
    before, after = text[:first], text[last:]
    if not before.endswith(GUARD):
        if GUARD in before[-len(GUARD) - 1 :]:
            raise features.FeatureError(f"{path} changed; review the saved passwords on Android")
        return text
    if not after.startswith(GUARD_END):
        raise features.FeatureError(f"{path} changed; review the saved passwords on Android")
    return before[: -len(GUARD)] + text[first:last] + after[len(GUARD_END) :]


def keep_database(src):
    features.replace_once(src / STORE / "BUILD.gn", STORE_SOURCES, STORE_SOURCES + KITE_STORE_SOURCES)
    folder = src / "components/password_manager/core/browser"
    header = folder / "password_store_factory_util.h"
    code = folder / "password_store_factory_util.cc"
    pieces = {
        header: ((DATABASE_INCLUDE, DATABASE_INCLUDE), (MADE_FOR_DESKTOP, MADE_FOR_DESKTOP)),
        code: ((DATABASE_INCLUDE, DATABASE_INCLUDE), (POLICY_STARTS, POLICY_ENDS), (CREATE_STARTS, CREATE_ENDS)),
    }
    for path, parts in pieces.items():
        text = features.read(path)
        for start, end in parts:
            text = without_guard(text, start, end, path.name)
        features.write(path, text)


def use_database(src):
    path = src / FACTORIES / "password_store_backend_factory.cc"
    features.replace_once(path, EMPTY_BACKEND, KITE_BACKEND + EMPTY_BACKEND)
    features.replace_once(path, EMPTY_BACKEND_INCLUDE, EMPTY_BACKEND_INCLUDE + KITE_BACKEND_INCLUDES)
    features.replace_once(src / FACTORIES / "password_manager_settings_service_factory.cc", NO_SETTINGS, KITE_SETTINGS)


def keep_key_in_keystore(src):
    process = src / "chrome/browser/browser_process_impl.cc"
    features.replace_once(process, POSIX_KEY_INCLUDE, POSIX_KEY_INCLUDE + KITE_KEY_INCLUDE)
    features.replace_once(process, POSIX_KEY, POSIX_KEY + KITE_KEY)
    prefs = src / "chrome/browser/prefs/browser_prefs.cc"
    features.add_include(prefs, "chrome/browser/browser_process_impl.h", "chrome/browser/kite/keystore_key_provider.h")
    features.replace_once(prefs, UPDATE_PREFS, UPDATE_PREFS + "  kite::KeystoreKeyProvider::RegisterPrefs(registry);\n")


def open_kite_page(src):
    path = src / LAUNCHER
    text = features.read(path)
    if OPEN_KITE in text:
        return
    first, last = between(text, OPEN_STARTS, OPEN_ENDS, path.name)
    text = text[:first] + OPEN_KITE + text[last:]
    for line in UNUSED_IMPORTS:
        text = text.replace(line, "", 1)
    if text.count(PROFILE_IMPORT) != 1:
        raise features.FeatureError(f"{path.name} changed; review the saved passwords on Android")
    features.write(path, text.replace(PROFILE_IMPORT, PAGES_IMPORT + PROFILE_IMPORT, 1))


def apply(src):
    keep_database(src)
    use_database(src)
    keep_key_in_keystore(src)
    open_kite_page(src)
