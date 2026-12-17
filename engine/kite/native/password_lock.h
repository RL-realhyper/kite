#ifndef CHROME_BROWSER_KITE_PASSWORD_LOCK_H_
#define CHROME_BROWSER_KITE_PASSWORD_LOCK_H_

class Profile;

namespace password_manager {
class KitePasswordLock;
}

namespace kite {

password_manager::KitePasswordLock& PasswordLockFor(Profile* profile);
bool ArePasswordsLocked(Profile* profile);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_PASSWORD_LOCK_H_
