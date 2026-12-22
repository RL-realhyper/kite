#include "chrome/browser/kite/crash_restore.h"

#include <memory>
#include <utility>

#include "base/functional/bind.h"
#include "base/location.h"
#include "base/memory/weak_ptr.h"
#include "base/task/sequenced_task_runner.h"
#include "base/time/time.h"
#include "chrome/browser/lifetime/browser_shutdown.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/sessions/exit_type_service.h"
#include "chrome/browser/sessions/session_restore.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/toasts/api/toast_id.h"
#include "chrome/browser/ui/toasts/toast_controller.h"
#include "components/prefs/pref_service.h"

namespace kite {

namespace {

constexpr char kRestorePref[] = "kite.restore_after_crash";
constexpr char kRestoredAtPref[] = "kite.restored_after_crash_at";
constexpr base::TimeDelta kTooSoon = base::Minutes(1);
constexpr base::TimeDelta kUntilTabsAreBack = base::Seconds(2);

bool IsClosing(BrowserWindowInterface* browser) {
  return !browser || browser->IsDeleteScheduled() ||
         browser_shutdown::HasShutdownStarted();
}

void SayTabsAreBack(base::WeakPtr<BrowserWindowInterface> browser) {
  if (IsClosing(browser.get())) {
    return;
  }
  ToastController* toasts = ToastController::From(browser.get());
  if (!toasts) {
    return;
  }
  ToastParams message(ToastId::kLinkCopied);
  message.body_string_override =
      u"Kite closed unexpectedly. Your tabs are back.";
  toasts->MaybeShowToast(std::move(message));
}

void Restore(base::WeakPtr<BrowserWindowInterface> browser,
             std::unique_ptr<ExitTypeService::CrashedLock> lock) {
  if (IsClosing(browser.get())) {
    return;
  }
  SessionRestore::RestoreSessionAfterCrash(browser.get());
  base::SequencedTaskRunner::GetCurrentDefault()->PostDelayedTask(
      FROM_HERE, base::BindOnce(&SayTabsAreBack, browser), kUntilTabsAreBack);
}

}  // namespace

bool RestoreAfterCrash(BrowserWindowInterface* browser) {
  PrefService* prefs = browser->GetProfile()->GetPrefs();
  if (!prefs->GetBoolean(kRestorePref)) {
    return false;
  }
  const base::Time now = base::Time::Now();
  const base::TimeDelta since = now - prefs->GetTime(kRestoredAtPref);
  if (since.is_positive() && since < kTooSoon) {
    return false;
  }
  prefs->SetTime(kRestoredAtPref, now);
  prefs->CommitPendingWrite();

  std::unique_ptr<ExitTypeService::CrashedLock> lock;
  if (ExitTypeService* exits =
          ExitTypeService::GetInstanceForProfile(browser->GetProfile())) {
    lock = exits->CreateCrashedLock();
  }
  base::SequencedTaskRunner::GetCurrentDefault()->PostTask(
      FROM_HERE,
      base::BindOnce(&Restore, browser->GetWeakPtr(), std::move(lock)));
  return true;
}

}  // namespace kite
