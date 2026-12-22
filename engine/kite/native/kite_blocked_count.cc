#include "components/subresource_filter/content/browser/kite_blocked_count.h"

#include <stdint.h>

#include <algorithm>
#include <string>
#include <utility>
#include <vector>

#include "base/no_destructor.h"
#include "base/strings/strcat.h"
#include "base/strings/string_number_conversions.h"
#include "base/time/time.h"
#include "components/prefs/pref_service.h"
#include "components/prefs/scoped_user_pref_update.h"
#include "components/user_prefs/user_prefs.h"
#include "content/public/browser/browser_context.h"
#include "content/public/browser/page.h"
#include "content/public/browser/render_frame_host.h"
#include "content/public/browser/web_contents.h"

namespace subresource_filter {

namespace {

constexpr int kMost = 99999;
constexpr int kMostPerDay = 9999999;
constexpr int kDaysKept = 7;
constexpr char kDays[] = "kite.blocked_days";
constexpr char kDaysText[] = "kite.blocked_days_text";

base::RepeatingClosureList& ChangeCallbacks() {
  static base::NoDestructor<base::RepeatingClosureList> callbacks;
  return *callbacks;
}

int Today() {
  return (base::Time::Now() - base::Time::UnixEpoch()).InDays();
}

bool IsRecent(const std::string& day) {
  int number = 0;
  const int age = base::StringToInt(day, &number) ? Today() - number : -1;
  return age >= 0 && age < kDaysKept;
}

void AddToToday(content::BrowserContext* context, int blocked) {
  PrefService* prefs = user_prefs::UserPrefs::Get(context);
  if (context->IsOffTheRecord() || !prefs || !prefs->FindPreference(kDays)) {
    return;
  }
  ScopedDictPrefUpdate days(prefs, kDays);
  std::vector<std::string> old_days;
  for (const auto [day, count] : *days) {
    if (!IsRecent(day)) {
      old_days.push_back(day);
    }
  }
  for (const std::string& day : old_days) {
    days->Remove(day);
  }
  const std::string today = base::NumberToString(Today());
  days->Set(today,
            std::min(kMostPerDay, days->FindInt(today).value_or(0) + blocked));
  if (!prefs->FindPreference(kDaysText)) {
    return;
  }
  std::string text;
  for (const auto [day, count] : *days) {
    base::StrAppend(&text,
                    {text.empty() ? "" : ",", day, ":",
                     base::NumberToString(count.GetIfInt().value_or(0))});
  }
  prefs->SetString(kDaysText, text);
}

}  // namespace

KiteBlockedCount::KiteBlockedCount(content::WebContents* contents)
    : content::WebContentsUserData<KiteBlockedCount>(*contents),
      content::WebContentsObserver(contents) {}

KiteBlockedCount::~KiteBlockedCount() = default;

KiteBlockedCount* KiteBlockedCount::For(content::WebContents* contents) {
  KiteBlockedCount::CreateForWebContents(contents);
  return KiteBlockedCount::FromWebContents(contents);
}

void KiteBlockedCount::Add(content::Page& page, int blocked) {
  if (blocked <= 0 || !page.IsPrimary()) {
    return;
  }
  content::WebContents* contents =
      content::WebContents::FromRenderFrameHost(&page.GetMainDocument());
  AddToToday(contents->GetBrowserContext(), std::min(blocked, kMost));
  KiteBlockedCount* counter = For(contents);
  counter->count_ = std::min(kMost, counter->count_ + std::min(blocked, kMost));
  counter->Changed();
}

int KiteBlockedCount::ThisWeek(PrefService* prefs) {
  int64_t sum = 0;
  if (prefs->FindPreference(kDays)) {
    for (const auto [day, blocked] : prefs->GetDict(kDays)) {
      sum += IsRecent(day) ? blocked.GetIfInt().value_or(0) : 0;
    }
  }
  return static_cast<int>(sum);
}

base::CallbackListSubscription KiteBlockedCount::AddChangeCallback(
    base::RepeatingClosure callback) {
  return ChangeCallbacks().Add(std::move(callback));
}

base::CallbackListSubscription KiteBlockedCount::AddCallback(
    base::RepeatingClosure callback) {
  return callbacks_.Add(std::move(callback));
}

void KiteBlockedCount::PrimaryPageChanged(content::Page& page) {
  count_ = 0;
  Changed();
}

void KiteBlockedCount::Changed() {
  callbacks_.Notify();
  ChangeCallbacks().Notify();
}

WEB_CONTENTS_USER_DATA_KEY_IMPL(KiteBlockedCount);

}  // namespace subresource_filter
