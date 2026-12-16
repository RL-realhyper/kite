#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_SYNC_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_SYNC_HANDLER_H_

#include <string>

#include "base/callback_list.h"
#include "base/memory/scoped_refptr.h"
#include "base/memory/weak_ptr.h"
#include "base/values.h"
#include "content/public/browser/web_ui_message_handler.h"
#include "ui/shell_dialogs/select_file_dialog.h"

namespace kite {
class SyncService;
}

class KiteSyncHandler : public content::WebUIMessageHandler,
                        public ui::SelectFileDialog::Listener {
 public:
  KiteSyncHandler();

  KiteSyncHandler(const KiteSyncHandler&) = delete;
  KiteSyncHandler& operator=(const KiteSyncHandler&) = delete;

  ~KiteSyncHandler() override;

  void RegisterMessages() override;
  void OnJavascriptAllowed() override;
  void OnJavascriptDisallowed() override;

  void FileSelected(const ui::SelectedFileInfo& file, int index) override;
  void FileSelectionCanceled() override;

 private:
  kite::SyncService* service();
  base::DictValue Snapshot();
  void SendSnapshot();
  void Answer(base::Value callback_id,
              const std::string& problem,
              base::Value result);
  void HandleGet(const base::ListValue& args);
  void HandleCreate(const base::ListValue& args);
  void HandleJoin(const base::ListValue& args);
  void HandleCode(const base::ListValue& args);
  void HandleOptions(const base::ListValue& args);
  void HandleChooseFolder(const base::ListValue& args);
  void HandleLeave(const base::ListValue& args);

  scoped_refptr<ui::SelectFileDialog> dialog_;
  base::CallbackListSubscription subscription_;
  base::WeakPtrFactory<KiteSyncHandler> weak_factory_{this};
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_SYNC_HANDLER_H_
