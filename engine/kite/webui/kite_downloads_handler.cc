#include "chrome/browser/ui/webui/kite/kite_downloads_handler.h"

#include <algorithm>
#include <utility>
#include <vector>

#include "base/files/file_path.h"
#include "base/functional/bind.h"
#include "base/time/time.h"
#include "chrome/browser/download/download_item_model.h"
#include "chrome/browser/download/download_prefs.h"
#include "chrome/browser/platform_util.h"
#include "chrome/browser/profiles/profile.h"
#include "components/download/public/common/download_item.h"
#include "components/download/public/common/download_source.h"
#include "components/download/public/common/download_url_parameters.h"
#include "content/public/browser/download_manager.h"
#include "content/public/browser/render_frame_host.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_ui.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "url/gurl.h"

namespace {

constexpr size_t kMostShown = 500;
constexpr size_t kLongestLink = 2048;
constexpr base::TimeDelta kPause = base::Milliseconds(250);

bool IsShown(download::DownloadItem* item) {
  return !item->IsTemporary() && !item->IsTransient() &&
         !item->GetFileNameToReportUser().empty() &&
         DownloadItemModel(item).ShouldShowInUi();
}

bool IsHeld(const download::DownloadItem* item) {
  return !item->IsDone() && (item->IsDangerous() || item->IsInsecure());
}

const char* StateOf(const download::DownloadItem* item) {
  if (IsHeld(item)) {
    return "blocked";
  }
  switch (item->GetState()) {
    case download::DownloadItem::IN_PROGRESS:
      return item->IsPaused() ? "paused" : "in_progress";
    case download::DownloadItem::COMPLETE:
      return "complete";
    case download::DownloadItem::CANCELLED:
      return "cancelled";
    default:
      return "failed";
  }
}

base::DictValue Describe(download::DownloadItem* item) {
  const GURL& address = item->GetURL();
  base::DictValue entry;
  entry.Set("id", item->GetGuid());
  entry.Set("fileName", item->GetFileNameToReportUser().AsUTF8Unsafe());
  entry.Set("url", address.spec().size() <= kLongestLink ? address.spec()
                                                         : std::string());
  entry.Set("host", address.GetHost());
  entry.Set("totalBytes", static_cast<double>(item->GetTotalBytes()));
  entry.Set("receivedBytes", static_cast<double>(item->GetReceivedBytes()));
  entry.Set("state", StateOf(item));
  entry.Set("startTime",
            item->GetStartTime().InMillisecondsFSinceUnixEpoch());
  if (!item->GetEndTime().is_null()) {
    entry.Set("endTime", item->GetEndTime().InMillisecondsFSinceUnixEpoch());
  }
  entry.Set("bytesPerSecond", static_cast<double>(item->CurrentSpeed()));
  entry.Set("missing", item->GetFileExternallyRemoved());
  entry.Set("openWhenDone", item->GetOpenWhenComplete());
  if (IsHeld(item)) {
    entry.Set("held", item->IsInsecure() ? "insecure" : "risky");
  }
  return entry;
}

}  // namespace

KiteDownloadsHandler::KiteDownloadsHandler() = default;

KiteDownloadsHandler::~KiteDownloadsHandler() = default;

content::DownloadManager* KiteDownloadsHandler::manager() {
  return notifier_ ? notifier_->GetManager() : nullptr;
}

void KiteDownloadsHandler::RegisterMessages() {
  web_ui()->RegisterMessageCallback(
      "kiteDownloadsGet", base::BindRepeating(&KiteDownloadsHandler::HandleGet,
                                              base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteDownloadsAct", base::BindRepeating(&KiteDownloadsHandler::HandleAct,
                                              base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteDownloadsClear",
      base::BindRepeating(&KiteDownloadsHandler::HandleClear,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteDownloadsFolder",
      base::BindRepeating(&KiteDownloadsHandler::HandleFolder,
                          base::Unretained(this)));
}

void KiteDownloadsHandler::OnJavascriptDisallowed() {
  timer_.Stop();
  notifier_.reset();
}

void KiteDownloadsHandler::OnManagerGoingDown(
    content::DownloadManager* manager) {
  timer_.Stop();
}

void KiteDownloadsHandler::OnDownloadCreated(content::DownloadManager* manager,
                                             download::DownloadItem* item) {
  TellSoon();
}

void KiteDownloadsHandler::OnDownloadUpdated(content::DownloadManager* manager,
                                             download::DownloadItem* item) {
  TellSoon();
}

void KiteDownloadsHandler::OnDownloadRemoved(content::DownloadManager* manager,
                                             download::DownloadItem* item) {
  TellSoon();
}

base::ListValue KiteDownloadsHandler::Snapshot() {
  content::DownloadManager::DownloadVector items;
  if (content::DownloadManager* source = manager()) {
    source->GetAllDownloads(&items);
  }
  std::erase_if(items, [](download::DownloadItem* item) {
    return !IsShown(item);
  });
  std::ranges::sort(items, std::ranges::greater(),
                    [](download::DownloadItem* item) {
                      return item->GetStartTime();
                    });
  base::ListValue list;
  for (download::DownloadItem* item : items) {
    if (list.size() == kMostShown) {
      break;
    }
    list.Append(Describe(item));
  }
  return list;
}

void KiteDownloadsHandler::TellSoon() {
  if (!timer_.IsRunning()) {
    timer_.Start(FROM_HERE, kPause, this, &KiteDownloadsHandler::Tell);
  }
}

void KiteDownloadsHandler::Tell() {
  if (IsJavascriptAllowed()) {
    FireWebUIListener("kite-downloads-changed", Snapshot());
  }
}

void KiteDownloadsHandler::Retry(download::DownloadItem* item) {
  if (item->CanResume()) {
    item->Resume(true);
    return;
  }
  const net::NetworkTrafficAnnotationTag annotation =
      net::DefineNetworkTrafficAnnotation("kite_downloads_retry", R"(
        semantics {
          sender: "Kite's downloads list"
          description: "Downloads a file again."
          trigger: "The user presses Download again."
          data: "None."
          destination: WEBSITE
        }
        policy {
          cookies_allowed: YES
          cookies_store: "user"
          setting: "Only happens when the user asks for it."
          policy_exception_justification: "Not implemented."
        })");
  auto request = web_ui()
                     ->GetWebContents()
                     ->GetPrimaryMainFrame()
                     ->CreateDownloadUrlParameters(item->GetURL(), annotation);
  request->set_content_initiated(true);
  request->set_initiator(item->GetRequestInitiator());
  request->set_download_source(download::DownloadSource::RETRY);
  manager()->DownloadUrl(std::move(request));
}

void KiteDownloadsHandler::HandleGet(const base::ListValue& args) {
  if (args.size() != 1 || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  if (!notifier_) {
    notifier_ = std::make_unique<download::AllDownloadItemNotifier>(
        Profile::FromWebUI(web_ui())->GetDownloadManager(), this);
  }
  if (content::DownloadManager* source = manager()) {
    source->CheckForHistoryFilesRemoval();
  }
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteDownloadsHandler::HandleAct(const base::ListValue& args) {
  if (args.size() != 2 || !args[0].is_string() || !args[1].is_string() ||
      !manager()) {
    return;
  }
  const std::string& action = args[0].GetString();
  download::DownloadItem* item =
      manager()->GetDownloadByGuid(args[1].GetString());
  if (!item) {
    return;
  }
  const bool clicked = web_ui()->GetWebContents()->HasRecentInteraction();
  if (action == "pause") {
    item->Pause();
  } else if (action == "resume") {
    item->Resume(true);
  } else if (action == "cancel") {
    item->Cancel(true);
  } else if (action == "remove") {
    item->Remove();
  } else if (action == "retry") {
    Retry(item);
  } else if (action == "show") {
    item->ShowDownloadInShell();
  } else if (action == "open" && clicked) {
    item->OpenDownload();
  } else if (action == "open-when-done" && clicked) {
    item->SetOpenWhenComplete(true);
  } else if (action == "keep-closed") {
    item->SetOpenWhenComplete(false);
  } else if (action == "keep" && clicked && IsHeld(item)) {
    if (item->IsInsecure()) {
      item->ValidateInsecureDownload();
    } else {
      item->ValidateDangerousDownload();
    }
  }
  TellSoon();
}

void KiteDownloadsHandler::HandleClear(const base::ListValue& args) {
  if (!manager()) {
    return;
  }
  content::DownloadManager::DownloadVector items;
  manager()->GetAllDownloads(&items);
  std::vector<std::string> finished;
  for (download::DownloadItem* item : items) {
    if (IsShown(item) && !IsHeld(item) &&
        item->GetState() != download::DownloadItem::IN_PROGRESS) {
      finished.push_back(item->GetGuid());
    }
  }
  items.clear();
  for (const std::string& id : finished) {
    if (download::DownloadItem* item = manager()->GetDownloadByGuid(id)) {
      item->Remove();
    }
  }
  TellSoon();
}

void KiteDownloadsHandler::HandleFolder(const base::ListValue& args) {
  if (manager() && web_ui()->GetWebContents()->HasRecentInteraction()) {
    platform_util::OpenItem(
        Profile::FromWebUI(web_ui()),
        DownloadPrefs::FromDownloadManager(manager())->DownloadPath(),
        platform_util::OPEN_FOLDER, platform_util::OpenOperationCallback());
  }
}
