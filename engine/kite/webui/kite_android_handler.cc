#include "chrome/browser/ui/webui/kite/kite_android_handler.h"

#include <optional>
#include <string>

#include "base/functional/bind.h"
#include "chrome/browser/bookmarks/bookmark_model_factory.h"
#include "chrome/browser/kite/android_bridge.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/webui/kite/kite_bookmark_import.h"
#include "components/bookmarks/browser/bookmark_model.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_ui.h"

namespace {

bookmarks::BookmarkModel* ModelFor(content::WebUI* web_ui) {
  bookmarks::BookmarkModel* model =
      BookmarkModelFactory::GetForBrowserContext(
          Profile::FromWebUI(web_ui)->GetOriginalProfile());
  return model && model->loaded() ? model : nullptr;
}

}  // namespace

KiteAndroidHandler::KiteAndroidHandler() = default;

KiteAndroidHandler::~KiteAndroidHandler() = default;

void KiteAndroidHandler::RegisterMessages() {
  const auto on = [this](const char* message,
                         void (KiteAndroidHandler::*act)(
                             const base::ListValue&)) {
    web_ui()->RegisterMessageCallback(
        message, base::BindRepeating(act, base::Unretained(this)));
  };
  on("kiteOpenAndroidSettings", &KiteAndroidHandler::HandleOpenSettings);
  on("kiteAndroidLook", &KiteAndroidHandler::HandleLook);
  on("kiteSetAndroidLook", &KiteAndroidHandler::HandleSetLook);
  on("kiteStartGet", &KiteAndroidHandler::HandleGet);
  on("kiteStartDefault", &KiteAndroidHandler::HandleDefault);
  on("kiteImportSources", &KiteAndroidHandler::HandleSources);
  on("kiteImportAdd", &KiteAndroidHandler::HandleAdd);
  on("kiteImportUndo", &KiteAndroidHandler::HandleUndo);
}

void KiteAndroidHandler::HandleOpenSettings(const base::ListValue& args) {
  if (args.size() == 1 && args[0].is_string()) {
    kite::OpenAndroidSettings(web_ui()->GetWebContents(), args[0].GetString());
  }
}

void KiteAndroidHandler::HandleLook(const base::ListValue& args) {
  if (!args.empty() && args[0].is_string()) {
    AllowJavascript();
    ResolveJavascriptCallback(args[0], base::Value(kite::AndroidLook()));
  }
}

void KiteAndroidHandler::HandleSetLook(const base::ListValue& args) {
  if (args.size() == 2 && args[0].is_string() && args[1].is_string()) {
    kite::SetAndroidLook(args[0].GetString(), args[1].GetString());
  }
}

void KiteAndroidHandler::Answer(const base::Value& callback) {
  AllowJavascript();
  base::DictValue state;
  state.Set("name", Profile::FromWebUI(web_ui())->GetProfileUserName());
  state.Set("isDefault", kite::IsDefaultBrowser());
  state.Set("canBeDefault", true);
  ResolveJavascriptCallback(callback, state);
}

void KiteAndroidHandler::HandleGet(const base::ListValue& args) {
  if (!args.empty() && args[0].is_string()) {
    Answer(args[0]);
  }
}

void KiteAndroidHandler::HandleDefault(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  if (!kite::IsDefaultBrowser()) {
    kite::ChooseDefaultBrowser(web_ui()->GetWebContents());
  }
  Answer(args[0]);
}

void KiteAndroidHandler::HandleSources(const base::ListValue& args) {
  if (!args.empty() && args[0].is_string()) {
    AllowJavascript();
    ResolveJavascriptCallback(args[0], base::ListValue());
  }
}

void KiteAndroidHandler::HandleAdd(const base::ListValue& args) {
  if (args.size() < 3 || !args[0].is_string() || !args[1].is_string() ||
      !args[2].is_list()) {
    return;
  }
  AllowJavascript();
  const std::optional<base::DictValue> answer =
      kite::AddImportedBookmarks(ModelFor(web_ui()), args[1].GetString(),
                                 args[2].GetList());
  if (answer) {
    ResolveJavascriptCallback(args[0], *answer);
  } else {
    RejectJavascriptCallback(args[0], base::Value());
  }
}

void KiteAndroidHandler::HandleUndo(const base::ListValue& args) {
  if (!args.empty() && args[0].is_string()) {
    kite::RemoveImportedBookmarks(ModelFor(web_ui()), args[0].GetString());
  }
}
