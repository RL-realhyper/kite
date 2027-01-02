#include "chrome/browser/kite/android_bridge.h"

#include <jni.h>

#include <memory>
#include <optional>
#include <string>

#include "base/android/jni_android.h"
#include "base/android/jni_string.h"
#include "base/callback_list.h"
#include "base/functional/bind.h"
#include "base/location.h"
#include "base/no_destructor.h"
#include "base/time/time.h"
#include "base/timer/timer.h"
#include "chrome/browser/kite/containers.h"
#include "chrome/browser/kite/element_blocker.h"
#include "chrome/browser/kite/screenshot_tool.h"
#include "chrome/browser/kite/update_service.h"
#include "chrome/browser/kite/vpn_route.h"
#include "chrome/browser/profiles/profile.h"
#include "components/subresource_filter/content/browser/kite_blocked_count.h"
#include "content/public/browser/web_contents.h"
#include "third_party/jni_zero/default_conversions.h"
#include "url/gurl.h"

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

void InstallUpdate(const std::string& file) {
  Java_KiteBridge_installUpdate(base::android::AttachCurrentThread(), file);
}

bool DownloadUpdate(const std::string& address, const std::string& version) {
  return Java_KiteBridge_downloadUpdate(base::android::AttachCurrentThread(),
                                        address, version);
}

int UpdateProgress() {
  return Java_KiteBridge_updateProgress(base::android::AttachCurrentThread());
}

std::string UpdateFile() {
  return Java_KiteBridge_updateFile(base::android::AttachCurrentThread());
}

void ForgetUpdate() {
  Java_KiteBridge_forgetUpdate(base::android::AttachCurrentThread());
}

bool WasAppUpdated() {
  return Java_KiteBridge_wasUpdated(base::android::AttachCurrentThread());
}

bool ShowWhatsNew() {
  return Java_KiteBridge_showWhatsNew(base::android::AttachCurrentThread());
}

bool RemindOfUpdate(const std::string& version) {
  return Java_KiteBridge_remindOfUpdate(base::android::AttachCurrentThread(),
                                        version);
}

void OpenAndroidSettings(content::WebContents* contents,
                         const std::string& screen) {
  Java_KiteBridge_openSettings(base::android::AttachCurrentThread(),
                               contents->GetJavaWebContents(), screen);
}

std::string AndroidLook() {
  return Java_KiteBridge_look(base::android::AttachCurrentThread());
}

void SetAndroidLook(const std::string& name, const std::string& value) {
  Java_KiteBridge_setLook(base::android::AttachCurrentThread(), name, value);
}

bool IsDefaultBrowser() {
  return Java_KiteBridge_isDefaultBrowser(
      base::android::AttachCurrentThread());
}

void ChooseDefaultBrowser(content::WebContents* contents) {
  Java_KiteBridge_chooseDefaultBrowser(base::android::AttachCurrentThread(),
                                       contents->GetJavaWebContents());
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

static void JNI_KiteBridge_TakeScreenshot(
    JNIEnv* env,
    const base::android::JavaRef<jobject>& contents) {
  kite::ScreenshotTool::Start(
      content::WebContents::FromJavaWebContents(contents));
}

static void JNI_KiteBridge_RememberPage(
    JNIEnv* env,
    const base::android::JavaRef<jobject>& contents) {
  kite::RememberPage(content::WebContents::FromJavaWebContents(contents));
}

static bool JNI_KiteBridge_HasUpdate(JNIEnv* env) {
  return kite::UpdateService::Get().IsOffering();
}

static bool JNI_KiteBridge_VpnIsOn(JNIEnv* env) {
  return kite::VpnIsOn();
}

static void JNI_KiteBridge_OnInstallEnded(JNIEnv* env, bool worked) {
  kite::UpdateService::Get().OnInstallEnded(worked);
}

static std::u16string JNI_KiteBridge_ContainerName(
    JNIEnv* env,
    const base::android::JavaRef<jobject>& contents) {
  content::WebContents* page =
      content::WebContents::FromJavaWebContents(contents);
  const std::string id = kite::ContainerOf(page);
  return id.empty()
             ? std::u16string()
             : kite::ContainerName(
                   Profile::FromBrowserContext(page->GetBrowserContext()), id);
}

static int32_t JNI_KiteBridge_ContainerColor(
    JNIEnv* env,
    const base::android::JavaRef<jobject>& contents) {
  content::WebContents* page =
      content::WebContents::FromJavaWebContents(contents);
  return page ? static_cast<int32_t>(kite::ContainerColor(
                    Profile::FromBrowserContext(page->GetBrowserContext()),
                    kite::ContainerOf(page)))
              : 0;
}

static base::android::ScopedJavaLocalRef<jobject>
JNI_KiteBridge_ContentsForLink(JNIEnv* env,
                               const base::android::JavaRef<jobject>& source,
                               const std::string& link,
                               bool hidden) {
  std::unique_ptr<content::WebContents> contents = kite::ContentsForLink(
      content::WebContents::FromJavaWebContents(source), GURL(link), hidden);
  return contents ? contents.release()->GetJavaWebContents() : nullptr;
}

DEFINE_JNI(KiteBridge)
