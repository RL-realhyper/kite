#include "components/password_manager/core/browser/password_store/kite_password_lock.h"

#include <map>
#include <utility>

#include "base/containers/span.h"
#include "base/functional/bind.h"
#include "base/location.h"
#include "base/no_destructor.h"
#include "components/password_manager/core/browser/password_store/login_database.h"
#include "crypto/secure_util.h"

namespace password_manager {

KitePasswordLock::KitePasswordLock() = default;
KitePasswordLock::~KitePasswordLock() = default;

KitePasswordLock& KitePasswordLock::For(const base::FilePath& database) {
  static base::NoDestructor<std::map<base::FilePath, KitePasswordLock>> locks;
  return (*locks)[database];
}

base::CallbackListSubscription KitePasswordLock::AddCallback(
    base::RepeatingClosure callback) {
  return callbacks_.Add(std::move(callback));
}

void KitePasswordLock::Run(Action action,
                           const std::string& password,
                           const std::string& fresh,
                           Answer answer) {
  if (!runner_) {
    std::move(answer).Run(false);
    return;
  }
  runner_->PostTaskAndReplyWithResult(
      FROM_HERE,
      base::BindOnce(
          [](base::WeakPtr<LoginDatabase> database, Action action,
             std::string password, std::string fresh) {
            const bool done =
                database && database->RunKiteLock(action, password, fresh);
            crypto::SecureZeroBuffer(base::as_writable_byte_span(password));
            crypto::SecureZeroBuffer(base::as_writable_byte_span(fresh));
            return done;
          },
          database_, action, password, fresh),
      std::move(answer));
}

void KitePasswordLock::Connect(scoped_refptr<base::SequencedTaskRunner> runner,
                               base::WeakPtr<LoginDatabase> database,
                               State state) {
  runner_ = std::move(runner);
  database_ = std::move(database);
  Update(state, false);
}

void KitePasswordLock::Update(State state, bool wanted) {
  state_ = state;
  wanted_ = state == State::kLocked && (wanted || wanted_);
  callbacks_.Notify();
}

}  // namespace password_manager
