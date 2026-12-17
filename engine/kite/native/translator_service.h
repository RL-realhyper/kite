#ifndef CHROME_BROWSER_KITE_TRANSLATOR_SERVICE_H_
#define CHROME_BROWSER_KITE_TRANSLATOR_SERVICE_H_

#include <map>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "base/containers/circular_deque.h"
#include "base/files/file_path.h"
#include "base/functional/callback.h"
#include "base/memory/raw_ptr.h"
#include "base/memory/weak_ptr.h"
#include "base/scoped_observation.h"
#include "base/supports_user_data.h"
#include "base/timer/timer.h"
#include "base/values.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/profiles/profile_observer.h"
#include "content/public/browser/web_contents_observer.h"
#include "content/public/browser/web_ui_data_source.h"

namespace content {
class WebContents;
}

namespace network {
class SimpleURLLoader;
}

namespace kite {

struct TranslatorModel {
  const char* from;
  const char* to;
  const char* name;
  int size;
  const char* sha256;
};

using TranslatorSteps = std::vector<const TranslatorModel*>;

inline constexpr std::string_view kTranslatorFiles = "translator-files/";

class TranslatorPage {
 public:
  virtual void Translate(int id,
                         base::ListValue steps,
                         const std::string& blocks) = 0;

 protected:
  virtual ~TranslatorPage() = default;
};

class TranslatorService : public base::SupportsUserData::Data,
                          public content::WebContentsObserver,
                          public ProfileObserver {
 public:
  using Ready = base::OnceCallback<void(bool)>;
  using Answer = base::OnceCallback<void(std::optional<std::string>)>;

  explicit TranslatorService(Profile* profile);
  TranslatorService(const TranslatorService&) = delete;
  TranslatorService& operator=(const TranslatorService&) = delete;
  ~TranslatorService() override;

  static TranslatorService& For(Profile* profile);
  static std::optional<TranslatorSteps> StepsFor(const std::string& from,
                                                 const std::string& to);
  static bool IsFile(const std::string& path);
  static void ReadFile(const base::FilePath& folder,
                       const std::string& path,
                       content::WebUIDataSource::GotDataCallback callback);
  static base::FilePath FolderFor(Profile* profile);

  void Prepare(const TranslatorSteps& steps, Ready ready);
  void Translate(const TranslatorSteps& steps,
                 const std::string& blocks,
                 Answer answer);

  void OnPageReady(content::WebContents* contents, TranslatorPage* page);
  void OnPageGone(TranslatorPage* page);
  void OnAnswer(int id, std::optional<std::string> blocks);

  void PrimaryMainFrameRenderProcessGone(
      base::TerminationStatus status) override;
  void OnProfileWillBeDestroyed(Profile* profile) override;

 private:
  struct Request {
    Request(const TranslatorSteps& steps,
            const std::string& blocks,
            Answer answer);
    Request(Request&&);
    ~Request();

    TranslatorSteps steps;
    std::string blocks;
    Answer answer;
    bool sent = false;
  };

  void PrepareNext();
  void OnLookedForFiles(TranslatorSteps missing);
  void Download(TranslatorSteps missing);
  void OnDownloaded(TranslatorSteps missing, base::FilePath file);
  void OnStored(TranslatorSteps missing, bool stored);
  void FinishPreparing(bool ready);
  void OpenPage();
  void SendWaiting();
  void ClosePage();
  void CloseIfIdle();

  const raw_ptr<Profile> profile_;
  const base::FilePath folder_;
  base::ScopedObservation<Profile, ProfileObserver> profile_observation_{this};
  base::circular_deque<std::pair<TranslatorSteps, Ready>> preparing_;
  std::unique_ptr<network::SimpleURLLoader> loader_;
  std::unique_ptr<content::WebContents> contents_;
  raw_ptr<TranslatorPage> page_ = nullptr;
  std::map<int, Request> requests_;
  int next_id_ = 1;
  base::OneShotTimer idle_;
  base::WeakPtrFactory<TranslatorService> weak_factory_{this};
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_TRANSLATOR_SERVICE_H_
