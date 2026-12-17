#include "chrome/browser/kite/password_lock.h"

#include "base/files/file_path.h"
#include "chrome/browser/profiles/profile.h"
#include "components/password_manager/core/browser/password_store/kite_password_lock.h"

namespace kite {

password_manager::KitePasswordLock& PasswordLockFor(Profile* profile) {
  return password_manager::KitePasswordLock::For(
      profile->GetOriginalProfile()->GetPath().Append(
          FILE_PATH_LITERAL("Login Data")));
}

bool ArePasswordsLocked(Profile* profile) {
  return PasswordLockFor(profile).state() ==
         password_manager::KitePasswordLock::State::kLocked;
}

}  // namespace kite
