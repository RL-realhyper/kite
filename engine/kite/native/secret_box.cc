#include "chrome/browser/kite/secret_box.h"

#include <utility>

#include "base/functional/bind.h"
#include "build/build_config.h"
#include "components/os_crypt/async/common/encryptor.h"

#if BUILDFLAG(IS_ANDROID)
#include "base/location.h"
#include "base/task/sequenced_task_runner.h"
#include "chrome/browser/kite/android_bridge.h"
#else
#include "base/base64.h"
#include "chrome/browser/browser_process.h"
#include "components/os_crypt/async/browser/os_crypt_async.h"
#endif

namespace kite {

SecretBox::SecretBox() = default;

SecretBox::~SecretBox() = default;

void SecretBox::OnEncryptorReady(
    base::OnceClosure ready,
    scoped_refptr<os_crypt_async::Encryptor> encryptor) {
  encryptor_ = std::move(encryptor);
  std::move(ready).Run();
}

#if BUILDFLAG(IS_ANDROID)
void SecretBox::Prepare(base::OnceClosure ready) {
  base::SequencedTaskRunner::GetCurrentDefault()->PostTask(
      FROM_HERE,
      base::BindOnce(&SecretBox::OnEncryptorReady, weak_factory_.GetWeakPtr(),
                     std::move(ready), nullptr));
}

std::optional<std::string> SecretBox::Lock(const std::string& opened) {
  std::string locked = LockInKeystore(opened);
  strong_ = !locked.empty();
  return strong_ ? std::make_optional(std::move(locked)) : std::nullopt;
}

std::optional<std::string> SecretBox::Open(const std::string& locked) {
  if (locked.empty()) {
    return std::nullopt;
  }
  std::string opened = OpenFromKeystore(locked);
  return opened.empty() ? std::nullopt : std::make_optional(std::move(opened));
}
#else
namespace {

bool IsStrong(const std::string& sealed) {
#if BUILDFLAG(IS_LINUX)
  return !sealed.starts_with("v10");
#else
  return true;
#endif
}

}  // namespace

void SecretBox::Prepare(base::OnceClosure ready) {
  g_browser_process->os_crypt_async()->GetInstance(
      base::BindOnce(&SecretBox::OnEncryptorReady, weak_factory_.GetWeakPtr(),
                     std::move(ready)));
}

std::optional<std::string> SecretBox::Lock(const std::string& opened) {
  std::string sealed;
  if (!encryptor_ || !encryptor_->EncryptString(opened, &sealed)) {
    strong_ = false;
    return std::nullopt;
  }
  strong_ = IsStrong(sealed);
  return base::Base64Encode(sealed);
}

std::optional<std::string> SecretBox::Open(const std::string& locked) {
  std::string sealed;
  std::string opened;
  if (!base::Base64Decode(locked, &sealed) || sealed.empty() || !encryptor_ ||
      !encryptor_->DecryptString(sealed, &opened)) {
    return std::nullopt;
  }
  strong_ = IsStrong(sealed);
  return opened;
}
#endif

}  // namespace kite
