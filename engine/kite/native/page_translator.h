#ifndef CHROME_BROWSER_KITE_PAGE_TRANSLATOR_H_
#define CHROME_BROWSER_KITE_PAGE_TRANSLATOR_H_

#include <optional>
#include <set>
#include <string>

#include "base/functional/callback.h"
#include "base/memory/weak_ptr.h"
#include "base/values.h"
#include "chrome/browser/kite/translator_service.h"
#include "components/translate/core/common/translate_errors.h"
#include "content/public/browser/global_routing_id.h"
#include "content/public/browser/web_contents_observer.h"
#include "content/public/browser/web_contents_user_data.h"

namespace kite {

class PageTranslator : public content::WebContentsObserver,
                       public content::WebContentsUserData<PageTranslator> {
 public:
  using Done = base::OnceCallback<void(translate::TranslateErrors)>;

  PageTranslator(const PageTranslator&) = delete;
  PageTranslator& operator=(const PageTranslator&) = delete;
  ~PageTranslator() override;

  static void Install();

  void Start(const std::string& from, const std::string& to, Done done);
  void Revert();

  void PrimaryPageChanged(content::Page& page) override;

 private:
  friend class content::WebContentsUserData<PageTranslator>;
  explicit PageTranslator(content::WebContents* contents);

  void OnPrepared(int run, bool ready);
  void LookForFrames(int run);
  void AskFrame(int run, content::GlobalRenderFrameHostId frame);
  void OnBlocks(int run,
                content::GlobalRenderFrameHostId frame,
                base::Value blocks);
  void OnTranslated(int run,
                    content::GlobalRenderFrameHostId frame,
                    std::optional<std::string> blocks);
  void OnPlaced(int run,
                content::GlobalRenderFrameHostId frame,
                base::Value result);
  void Finish(translate::TranslateErrors error);
  void Forget();

  std::string to_;
  TranslatorSteps steps_;
  Done done_;
  std::set<content::GlobalRenderFrameHostId> frames_;
  int run_ = 0;
  base::WeakPtrFactory<PageTranslator> weak_factory_{this};

  WEB_CONTENTS_USER_DATA_KEY_DECL();
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_PAGE_TRANSLATOR_H_
