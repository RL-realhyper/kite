#include "chrome/browser/kite/translator_service.h"

#include <stdint.h>

#include <algorithm>
#include <utility>

#include "base/check.h"
#include "base/files/file_util.h"
#include "base/functional/bind.h"
#include "base/location.h"
#include "base/memory/ref_counted_memory.h"
#include "base/strings/strcat.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/string_util.h"
#include "base/task/sequenced_task_runner.h"
#include "base/task/thread_pool.h"
#include "base/time/time.h"
#include "chrome/browser/browser_process.h"
#include "chrome/browser/kite/translator_models.h"
#include "chrome/browser/net/system_network_context_manager.h"
#include "content/public/browser/navigation_controller.h"
#include "content/public/browser/web_contents.h"
#include "crypto/hash.h"
#include "net/base/load_flags.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/shared_url_loader_factory.h"
#include "services/network/public/cpp/simple_url_loader.h"
#include "services/network/public/mojom/fetch_api.mojom.h"
#include "url/gurl.h"

namespace kite {

namespace {

constexpr char kServiceKey[] = "kite_translator";
constexpr char kPageAddress[] = "chrome://kite/translator";
constexpr char kFilesAddress[] =
    "https://github.com/RL-realhyper/kite/releases/download/translation-files/";
constexpr char kEnglish[] = "en";
constexpr base::TimeDelta kIdle = base::Minutes(3);

constexpr net::NetworkTrafficAnnotationTag kTraffic =
    net::DefineNetworkTrafficAnnotation("kite_translator", R"(
        semantics {
          sender: "Kite translator"
          description: "Downloads the files for one language so pages can be translated on this device."
          trigger: "The user translates a page in a language Kite has no files for yet."
          data: "The name of the language file."
          destination: OTHER
          destination_other: "GitHub, where Kite's files are published."
        }
        policy {
          cookies_allowed: NO
          setting: "Settings, Languages, Offer to translate pages."
          policy_exception_justification: "Only runs after the user asks for a translation."
        })");

const TranslatorModel* FindModel(std::string_view from, std::string_view to) {
  for (const TranslatorModel& model : kTranslatorModels) {
    if (from == model.from && to == model.to) {
      return &model;
    }
  }
  return nullptr;
}

const TranslatorModel* FindFile(std::string_view name) {
  for (const TranslatorModel& model : kTranslatorModels) {
    if (name == model.name) {
      return &model;
    }
  }
  return nullptr;
}

TranslatorSteps FindMissing(const base::FilePath& folder,
                            const TranslatorSteps& steps) {
  TranslatorSteps missing;
  for (const TranslatorModel* model : steps) {
    if (base::GetFileSize(folder.AppendASCII(model->name)).value_or(0) !=
        model->size) {
      missing.push_back(model);
    }
  }
  return missing;
}

bool Store(const base::FilePath& file,
           const base::FilePath& folder,
           const TranslatorModel* model) {
  const std::optional<std::vector<uint8_t>> data = base::ReadFileToBytes(file);
  const bool right =
      data && base::HexEncodeLower(crypto::hash::Sha256(*data)) ==
                  std::string_view(model->sha256);
  const bool stored = right && base::CreateDirectory(folder) &&
                      base::Move(file, folder.AppendASCII(model->name));
  if (!stored) {
    base::DeleteFile(file);
  }
  return stored;
}

scoped_refptr<base::RefCountedMemory> Read(const base::FilePath& file) {
  std::optional<std::vector<uint8_t>> data = base::ReadFileToBytes(file);
  return data ? base::MakeRefCounted<base::RefCountedBytes>(std::move(*data))
              : nullptr;
}

}  // namespace

TranslatorService::Request::Request(const TranslatorSteps& steps,
                                    const std::string& blocks,
                                    Answer answer)
    : steps(steps), blocks(blocks), answer(std::move(answer)) {}
TranslatorService::Request::Request(Request&&) = default;
TranslatorService::Request::~Request() = default;

TranslatorService::TranslatorService(Profile* profile)
    : profile_(profile), folder_(FolderFor(profile)) {
  profile_observation_.Observe(profile);
}

TranslatorService::~TranslatorService() = default;

TranslatorService& TranslatorService::For(Profile* profile) {
  Profile* original = profile->GetOriginalProfile();
  auto* service =
      static_cast<TranslatorService*>(original->GetUserData(&kServiceKey));
  if (!service) {
    auto created = std::make_unique<TranslatorService>(original);
    service = created.get();
    original->SetUserData(&kServiceKey, std::move(created));
  }
  return *service;
}

base::FilePath TranslatorService::FolderFor(Profile* profile) {
  return profile->GetOriginalProfile()->GetPath().DirName().AppendASCII(
      "Kite Translator");
}

std::optional<TranslatorSteps> TranslatorService::StepsFor(
    const std::string& from,
    const std::string& to) {
  if (from == to) {
    return std::nullopt;
  }
  TranslatorSteps steps;
  if (from == kEnglish || to == kEnglish) {
    steps = {FindModel(from, to)};
  } else {
    steps = {FindModel(from, kEnglish), FindModel(kEnglish, to)};
  }
  const bool complete = std::ranges::all_of(
      steps, [](const TranslatorModel* model) { return model != nullptr; });
  return complete ? std::make_optional(steps) : std::nullopt;
}

bool TranslatorService::IsFile(const std::string& path) {
  return base::StartsWith(path, kTranslatorFiles) &&
         FindFile(std::string_view(path).substr(kTranslatorFiles.size()));
}

void TranslatorService::ReadFile(
    const base::FilePath& folder,
    const std::string& path,
    content::WebUIDataSource::GotDataCallback callback) {
  base::ThreadPool::PostTaskAndReplyWithResult(
      FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
      base::BindOnce(&Read,
                     folder.AppendASCII(path.substr(kTranslatorFiles.size()))),
      std::move(callback));
}

void TranslatorService::Prepare(const TranslatorSteps& steps, Ready ready) {
  preparing_.emplace_back(steps, std::move(ready));
  if (preparing_.size() == 1) {
    PrepareNext();
  }
}

void TranslatorService::PrepareNext() {
  if (preparing_.empty()) {
    return;
  }
  base::ThreadPool::PostTaskAndReplyWithResult(
      FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
      base::BindOnce(&FindMissing, folder_, preparing_.front().first),
      base::BindOnce(&TranslatorService::OnLookedForFiles,
                     weak_factory_.GetWeakPtr()));
}

void TranslatorService::OnLookedForFiles(TranslatorSteps missing) {
  Download(std::move(missing));
}

void TranslatorService::Download(TranslatorSteps missing) {
  if (missing.empty()) {
    FinishPreparing(true);
    return;
  }
  const TranslatorModel* model = missing.front();
  auto request = std::make_unique<network::ResourceRequest>();
  request->url = GURL(base::StrCat({kFilesAddress, model->name}));
  request->credentials_mode = network::mojom::CredentialsMode::kOmit;
  request->load_flags = net::LOAD_BYPASS_CACHE | net::LOAD_DISABLE_CACHE;
  loader_ = network::SimpleURLLoader::Create(std::move(request), kTraffic);
  loader_->DownloadToTempFile(
      g_browser_process->system_network_context_manager()
          ->GetSharedURLLoaderFactory()
          .get(),
      base::BindOnce(&TranslatorService::OnDownloaded,
                     weak_factory_.GetWeakPtr(), std::move(missing)),
      model->size);
}

void TranslatorService::OnDownloaded(TranslatorSteps missing,
                                     base::FilePath file) {
  loader_.reset();
  if (file.empty()) {
    FinishPreparing(false);
    return;
  }
  const TranslatorModel* model = missing.front();
  base::ThreadPool::PostTaskAndReplyWithResult(
      FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
      base::BindOnce(&Store, file, folder_, model),
      base::BindOnce(&TranslatorService::OnStored, weak_factory_.GetWeakPtr(),
                     std::move(missing)));
}

void TranslatorService::OnStored(TranslatorSteps missing, bool stored) {
  if (!stored) {
    FinishPreparing(false);
    return;
  }
  missing.erase(missing.begin());
  Download(std::move(missing));
}

void TranslatorService::FinishPreparing(bool ready) {
  CHECK(!preparing_.empty());
  Ready callback = std::move(preparing_.front().second);
  preparing_.pop_front();
  PrepareNext();
  std::move(callback).Run(ready);
}

void TranslatorService::Translate(const TranslatorSteps& steps,
                                  const std::string& blocks,
                                  Answer answer) {
  requests_.emplace(next_id_++, Request(steps, blocks, std::move(answer)));
  idle_.Stop();
  OpenPage();
  SendWaiting();
}

void TranslatorService::OpenPage() {
  if (contents_) {
    return;
  }
  contents_ =
      content::WebContents::Create(content::WebContents::CreateParams(profile_));
  Observe(contents_.get());
  contents_->GetController().LoadURLWithParams(
      content::NavigationController::LoadURLParams(GURL(kPageAddress)));
}

void TranslatorService::OnPageReady(content::WebContents* contents,
                                    TranslatorPage* page) {
  if (contents_ && contents == contents_.get()) {
    page_ = page;
    SendWaiting();
  }
}

void TranslatorService::OnPageGone(TranslatorPage* page) {
  if (page_ == page) {
    page_ = nullptr;
  }
}

void TranslatorService::SendWaiting() {
  if (!page_) {
    return;
  }
  for (auto& [id, request] : requests_) {
    if (request.sent) {
      continue;
    }
    request.sent = true;
    base::ListValue steps;
    for (const TranslatorModel* model : request.steps) {
      base::DictValue step;
      step.Set("from", model->from);
      step.Set("to", model->to);
      step.Set("name", model->name);
      steps.Append(std::move(step));
    }
    page_->Translate(id, std::move(steps), request.blocks);
  }
}

void TranslatorService::OnAnswer(int id, std::optional<std::string> blocks) {
  const auto found = requests_.find(id);
  if (found == requests_.end()) {
    return;
  }
  Answer answer = std::move(found->second.answer);
  requests_.erase(found);
  if (requests_.empty()) {
    idle_.Start(FROM_HERE, kIdle,
                base::BindOnce(&TranslatorService::CloseIfIdle,
                               base::Unretained(this)));
  }
  std::move(answer).Run(std::move(blocks));
}

void TranslatorService::CloseIfIdle() {
  if (requests_.empty()) {
    ClosePage();
  }
}

void TranslatorService::ClosePage() {
  Observe(nullptr);
  page_ = nullptr;
  contents_.reset();
  std::map<int, Request> unanswered = std::move(requests_);
  requests_.clear();
  for (auto& [id, request] : unanswered) {
    std::move(request.answer).Run(std::nullopt);
  }
}

void TranslatorService::PrimaryMainFrameRenderProcessGone(
    base::TerminationStatus status) {
  base::SequencedTaskRunner::GetCurrentDefault()->PostTask(
      FROM_HERE, base::BindOnce(&TranslatorService::ClosePage,
                                weak_factory_.GetWeakPtr()));
}

void TranslatorService::OnProfileWillBeDestroyed(Profile* profile) {
  profile_observation_.Reset();
  weak_factory_.InvalidateWeakPtrs();
  loader_.reset();
  idle_.Stop();
  ClosePage();
}

}  // namespace kite
