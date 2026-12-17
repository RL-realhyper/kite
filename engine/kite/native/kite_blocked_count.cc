#include "components/subresource_filter/content/browser/kite_blocked_count.h"

#include <algorithm>
#include <utility>

#include "content/public/browser/page.h"
#include "content/public/browser/render_frame_host.h"
#include "content/public/browser/web_contents.h"

namespace subresource_filter {

namespace {

constexpr int kMost = 99999;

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
  KiteBlockedCount* counter = For(
      content::WebContents::FromRenderFrameHost(&page.GetMainDocument()));
  counter->count_ = std::min(kMost, counter->count_ + std::min(blocked, kMost));
  counter->callbacks_.Notify();
}

base::CallbackListSubscription KiteBlockedCount::AddCallback(
    base::RepeatingClosure callback) {
  return callbacks_.Add(std::move(callback));
}

void KiteBlockedCount::PrimaryPageChanged(content::Page& page) {
  count_ = 0;
  callbacks_.Notify();
}

WEB_CONTENTS_USER_DATA_KEY_IMPL(KiteBlockedCount);

}  // namespace subresource_filter
