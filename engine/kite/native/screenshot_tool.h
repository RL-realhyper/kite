#ifndef CHROME_BROWSER_KITE_SCREENSHOT_TOOL_H_
#define CHROME_BROWSER_KITE_SCREENSHOT_TOOL_H_

#include <string>

#include "base/memory/weak_ptr.h"
#include "base/timer/timer.h"
#include "base/values.h"
#include "content/public/browser/render_widget_host_view.h"
#include "content/public/browser/web_contents_observer.h"
#include "content/public/browser/web_contents_user_data.h"

namespace kite {

class ScreenshotTool : public content::WebContentsObserver,
                       public content::WebContentsUserData<ScreenshotTool> {
 public:
  ScreenshotTool(const ScreenshotTool&) = delete;
  ScreenshotTool& operator=(const ScreenshotTool&) = delete;
  ~ScreenshotTool() override;

  static void Start(content::WebContents* contents);

  void PrimaryPageChanged(content::Page& page) override;

 private:
  friend class content::WebContentsUserData<ScreenshotTool>;
  explicit ScreenshotTool(content::WebContents* contents);

  void Open();
  void Ask();
  void OnAnswer(base::Value answer);
  void TakePicture(bool save, const base::DictValue& area);
  void OnPicture(bool save, const content::CopyFromSurfaceResult& picture);
  void Save(std::string address);
  void Finish(bool worked);

  base::RepeatingTimer asking_;
  base::WeakPtrFactory<ScreenshotTool> weak_factory_{this};

  WEB_CONTENTS_USER_DATA_KEY_DECL();
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_SCREENSHOT_TOOL_H_
