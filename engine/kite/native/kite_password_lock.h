#ifndef COMPONENTS_PASSWORD_MANAGER_CORE_BROWSER_PASSWORD_STORE_KITE_PASSWORD_LOCK_H_
#define COMPONENTS_PASSWORD_MANAGER_CORE_BROWSER_PASSWORD_STORE_KITE_PASSWORD_LOCK_H_

#include <string>

#include "base/callback_list.h"
#include "base/files/file_path.h"
#include "base/functional/callback.h"
#include "base/memory/scoped_refptr.h"
#include "base/memory/weak_ptr.h"
#include "base/task/sequenced_task_runner.h"

namespace password_manager {

class LoginDatabase;

class KitePasswordLock {
 public:
  enum class State { kUnknown, kOff, kLocked, kOpen };
  enum class Action { kUnlock, kLock, kSet, kChange, kRemove, kErase };
  using Answer = base::OnceCallback<void(bool)>;

  KitePasswordLock();
  KitePasswordLock(const KitePasswordLock&) = delete;
  KitePasswordLock& operator=(const KitePasswordLock&) = delete;
  ~KitePasswordLock();

  static KitePasswordLock& For(const base::FilePath& database);

  State state() const { return state_; }
  bool wanted() const { return wanted_; }

  base::CallbackListSubscription AddCallback(base::RepeatingClosure callback);
  void Run(Action action,
           const std::string& password,
           const std::string& fresh,
           Answer answer);

  void Connect(scoped_refptr<base::SequencedTaskRunner> runner,
               base::WeakPtr<LoginDatabase> database,
               State state);
  void Update(State state, bool wanted);

 private:
  State state_ = State::kUnknown;
  bool wanted_ = false;
  scoped_refptr<base::SequencedTaskRunner> runner_;
  base::WeakPtr<LoginDatabase> database_;
  base::RepeatingClosureList callbacks_;
};

}  // namespace password_manager

#endif  // COMPONENTS_PASSWORD_MANAGER_CORE_BROWSER_PASSWORD_STORE_KITE_PASSWORD_LOCK_H_
