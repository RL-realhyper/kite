#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_DOWNLOADS_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_DOWNLOADS_HANDLER_H_

#include <memory>
#include <string>

#include "base/timer/timer.h"
#include "base/values.h"
#include "components/download/content/public/all_download_item_notifier.h"
#include "content/public/browser/web_ui_message_handler.h"

namespace content {
class DownloadManager;
}

namespace download {
class DownloadItem;
}

class KiteDownloadsHandler : public content::WebUIMessageHandler,
                             public download::AllDownloadItemNotifier::Observer {
 public:
  KiteDownloadsHandler();
  KiteDownloadsHandler(const KiteDownloadsHandler&) = delete;
  KiteDownloadsHandler& operator=(const KiteDownloadsHandler&) = delete;
  ~KiteDownloadsHandler() override;

  void RegisterMessages() override;
  void OnJavascriptDisallowed() override;

  void OnManagerGoingDown(content::DownloadManager* manager) override;
  void OnDownloadCreated(content::DownloadManager* manager,
                         download::DownloadItem* item) override;
  void OnDownloadUpdated(content::DownloadManager* manager,
                         download::DownloadItem* item) override;
  void OnDownloadRemoved(content::DownloadManager* manager,
                         download::DownloadItem* item) override;

 private:
  content::DownloadManager* manager();
  base::ListValue Snapshot();
  void TellSoon();
  void Tell();
  void Retry(download::DownloadItem* item);

  void HandleGet(const base::ListValue& args);
  void HandleAct(const base::ListValue& args);
  void HandleClear(const base::ListValue& args);
  void HandleFolder(const base::ListValue& args);

  std::unique_ptr<download::AllDownloadItemNotifier> notifier_;
  base::OneShotTimer timer_;
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_DOWNLOADS_HANDLER_H_
