#include "chrome/browser/kite/android_bridge.h"

#include <jni.h>

#include <optional>

#include "base/android/jni_android.h"
#include "base/android/jni_string.h"
#include "base/callback_list.h"
#include "base/functional/bind.h"
#include "base/location.h"
#include "base/no_destructor.h"
#include "base/time/time.h"
#include "base/timer/timer.h"
#include "chrome/browser/kite/element_blocker.h"
#include "components/subresource_filter/content/browser/kite_blocked_count.h"
#include "content/public/browser/web_contents.h"

#include "chrome/android/chrome_jni_headers/KiteBridge_jni.h"

namespace kite {

namespace {

using subresource_filter::KiteBlockedCount;

constexpr base::TimeDelta kGather = base::Milliseconds(150);

class BlockedNotice {
 public:
  BlockedNotice()
      : subscription_(KiteBlockedCount::AddChangeCallback(
            base::BindRepeating(&BlockedNotice::Later,
                                base::Unretained(this)))) {}

 private:
  void Later() {
    if (!timer_.IsRunning()) {
      timer_.Start(FROM_HERE, kGather, base::BindOnce(&BlockedNotice::Tell));
    }
  }

  static void Tell() {
    Java_KiteBridge_onBlockedChanged(base::android::AttachCurrentThread());
  }

  base::OneShotTimer timer_;
  base::CallbackListSubscription subscription_;
};

}  // namespace

void StartAndroidBridge() {
  static base::NoDestructor<BlockedNotice> notice;
}

std::string LockInKeystore(const std::string& opened) {
  return Java_KiteBridge_lock(base::android::AttachCurrentThread(), opened);
}

std::string OpenFromKeystore(const std::string& locked) {
  return Java_KiteBridge_open(base::android::AttachCurrentThread(), locked);
}

void SetLookingNearby(bool wanted) {
  Java_KiteBridge_lookNearby(base::android::AttachCurrentThread(), wanted);
}

}  // namespace kite

static int32_t JNI_KiteBridge_BlockedOnPage(
    JNIEnv* env,
    const base::android::JavaRef<jobject>& contents) {
  content::WebContents* page =
      content::WebContents::FromJavaWebContents(contents);
  const auto* counter =
      page ? subresource_filter::KiteBlockedCount::FromWebContents(page)
           : nullptr;
  return counter ? counter->count() : 0;
}

static void JNI_KiteBridge_BlockElement(
    JNIEnv* env,
    const base::android::JavaRef<jobject>& contents) {
  kite::ElementBlocker::Start(
      content::WebContents::FromJavaWebContents(contents), std::nullopt);
}

DEFINE_JNI(KiteBridge)
