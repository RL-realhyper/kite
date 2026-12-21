#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_START_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_START_HANDLER_H_

#include <stddef.h>
#include <stdint.h>

#include <memory>
#include <string>

#include "base/memory/raw_ptr.h"
#include "base/memory/weak_ptr.h"
#include "base/values.h"
#include "chrome/browser/importer/importer_progress_observer.h"
#include "chrome/browser/shell_integration.h"
#include "components/user_data_importer/common/importer_data_types.h"
#include "content/public/browser/web_ui_message_handler.h"

class ExternalProcessImporterHost;
class ImporterList;

class KiteStartHandler : public content::WebUIMessageHandler,
                         public importer::ImporterProgressObserver {
 public:
  KiteStartHandler();
  KiteStartHandler(const KiteStartHandler&) = delete;
  KiteStartHandler& operator=(const KiteStartHandler&) = delete;
  ~KiteStartHandler() override;

  void RegisterMessages() override;
  void OnJavascriptDisallowed() override;

  void ImportStarted() override;
  void ImportItemStarted(user_data_importer::ImportItem item) override;
  void ImportItemEnded(user_data_importer::ImportItem item) override;
  void ImportEnded() override;

 private:
  void HandleGet(const base::ListValue& args);
  void HandleName(const base::ListValue& args);
  void HandleDefault(const base::ListValue& args);
  void HandleSources(const base::ListValue& args);
  void HandleRun(const base::ListValue& args);
  void HandleAdd(const base::ListValue& args);
  void HandleUndo(const base::ListValue& args);

  void OnDefaultKnown(const std::string& callback,
                      shell_integration::DefaultWebClientState state);
  void OnSources(const std::string& callback);
  void StopWatching();

  std::unique_ptr<ImporterList> sources_;
  bool sources_known_ = false;
  raw_ptr<ExternalProcessImporterHost> host_ = nullptr;
  std::string import_callback_;
  uint16_t brought_ = 0;
  size_t bookmarks_before_ = 0;
  base::WeakPtrFactory<KiteStartHandler> weak_factory_{this};
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_START_HANDLER_H_
