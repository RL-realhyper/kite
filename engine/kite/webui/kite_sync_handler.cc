#include "chrome/browser/ui/webui/kite/kite_sync_handler.h"

#include <utility>

#include "base/files/file_path.h"
#include "base/functional/bind.h"
#include "chrome/browser/kite/sync_service.h"
#include "chrome/browser/profiles/profile.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_ui.h"
#include "ui/shell_dialogs/select_file_policy.h"
#include "ui/shell_dialogs/selected_file_info.h"

namespace {

bool HasId(const base::ListValue& args) {
  return !args.empty() && args[0].is_string();
}

}  // namespace

KiteSyncHandler::KiteSyncHandler() = default;

KiteSyncHandler::~KiteSyncHandler() {
  if (dialog_) {
    dialog_->ListenerDestroyed();
  }
}

kite::SyncService* KiteSyncHandler::service() {
  return kite::SyncService::For(Profile::FromWebUI(web_ui()));
}

void KiteSyncHandler::RegisterMessages() {
  web_ui()->RegisterMessageCallback(
      "kiteSyncGet", base::BindRepeating(&KiteSyncHandler::HandleGet,
                                         base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSyncCreate", base::BindRepeating(&KiteSyncHandler::HandleCreate,
                                            base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSyncJoin", base::BindRepeating(&KiteSyncHandler::HandleJoin,
                                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSyncCode", base::BindRepeating(&KiteSyncHandler::HandleCode,
                                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSyncOptions", base::BindRepeating(&KiteSyncHandler::HandleOptions,
                                             base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSyncChooseFolder",
      base::BindRepeating(&KiteSyncHandler::HandleChooseFolder,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSyncLeave", base::BindRepeating(&KiteSyncHandler::HandleLeave,
                                           base::Unretained(this)));
}

void KiteSyncHandler::OnJavascriptAllowed() {
  if (kite::SyncService* sync = service()) {
    subscription_ = sync->AddCallback(base::BindRepeating(
        &KiteSyncHandler::SendSnapshot, base::Unretained(this)));
  }
}

void KiteSyncHandler::OnJavascriptDisallowed() {
  subscription_ = {};
  weak_factory_.InvalidateWeakPtrs();
}

base::DictValue KiteSyncHandler::Snapshot() {
  if (kite::SyncService* sync = service()) {
    return sync->Snapshot();
  }
  base::DictValue result;
  result.Set("ready", true);
  result.Set("unavailable", true);
  return result;
}

void KiteSyncHandler::SendSnapshot() {
  FireWebUIListener("kite-sync-changed", Snapshot());
}

void KiteSyncHandler::Answer(base::Value callback_id,
                             const std::string& problem,
                             base::Value result) {
  if (problem.empty()) {
    ResolveJavascriptCallback(callback_id, result);
  } else {
    RejectJavascriptCallback(callback_id, base::Value(problem));
  }
}

void KiteSyncHandler::HandleGet(const base::ListValue& args) {
  if (!HasId(args)) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteSyncHandler::HandleCreate(const base::ListValue& args) {
  kite::SyncService* sync = service();
  if (!HasId(args) || !sync) {
    return;
  }
  AllowJavascript();
  sync->Create(base::BindOnce(&KiteSyncHandler::Answer,
                              weak_factory_.GetWeakPtr(), args[0].Clone()));
}

void KiteSyncHandler::HandleJoin(const base::ListValue& args) {
  kite::SyncService* sync = service();
  if (!HasId(args) || args.size() != 2 || !args[1].is_string() || !sync) {
    return;
  }
  AllowJavascript();
  sync->Join(args[1].GetString(),
             base::BindOnce(&KiteSyncHandler::Answer,
                            weak_factory_.GetWeakPtr(), args[0].Clone()));
}

void KiteSyncHandler::HandleCode(const base::ListValue& args) {
  kite::SyncService* sync = service();
  if (!HasId(args) || !sync) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(args[0], base::Value(sync->code()));
}

void KiteSyncHandler::HandleOptions(const base::ListValue& args) {
  kite::SyncService* sync = service();
  if (!HasId(args) || args.size() != 2 || !args[1].is_dict() || !sync) {
    return;
  }
  AllowJavascript();
  base::DictValue options = args[1].GetDict().Clone();
  const std::string* folder = options.FindString("folder");
  const bool allowed = !folder || folder->empty();
  Answer(args[0].Clone(),
         allowed && sync->SetOptions(options) ? std::string() : "refused",
         base::Value());
}

void KiteSyncHandler::HandleChooseFolder(const base::ListValue& args) {
  if (!HasId(args) || !service()) {
    return;
  }
  AllowJavascript();
  if (!dialog_) {
    dialog_ = ui::SelectFileDialog::Create(this, nullptr);
    dialog_->SelectFile(
        ui::SelectFileDialog::SELECT_EXISTING_FOLDER,
        u"Choose a folder that your devices share", base::FilePath(), nullptr,
        0, base::FilePath::StringType(),
        web_ui()->GetWebContents()->GetTopLevelNativeWindow());
  }
  ResolveJavascriptCallback(args[0], base::Value());
}

void KiteSyncHandler::FileSelected(const ui::SelectedFileInfo& file,
                                   int index) {
  dialog_ = nullptr;
  if (kite::SyncService* sync = service()) {
    base::DictValue options;
    options.Set("folder", file.file_path.AsUTF8Unsafe());
    sync->SetOptions(options);
  }
}

void KiteSyncHandler::FileSelectionCanceled() {
  dialog_ = nullptr;
}

void KiteSyncHandler::HandleLeave(const base::ListValue& args) {
  kite::SyncService* sync = service();
  if (!HasId(args) || !sync) {
    return;
  }
  AllowJavascript();
  sync->Leave(base::BindOnce(&KiteSyncHandler::Answer,
                             weak_factory_.GetWeakPtr(), args[0].Clone()));
}
