#include "chrome/browser/kite/page_translator.h"

#include <string_view>
#include <utility>

#include "base/functional/bind.h"
#include "base/i18n/rtl.h"
#include "base/json/string_escape.h"
#include "base/location.h"
#include "base/strings/strcat.h"
#include "base/strings/utf_string_conversions.h"
#include "base/task/sequenced_task_runner.h"
#include "base/time/time.h"
#include "chrome/browser/kite/translator_page_script.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/common/chrome_isolated_world_ids.h"
#include "components/translate/content/browser/content_translate_driver.h"
#include "content/public/browser/render_frame_host.h"
#include "content/public/browser/visibility.h"
#include "content/public/browser/web_contents.h"
#include "url/gurl.h"

namespace kite {

namespace {

using translate::TranslateErrors;

constexpr base::TimeDelta kLookAgain = base::Seconds(1);
constexpr base::TimeDelta kLookAgainHidden = base::Seconds(5);

std::string ModelLanguage(const std::string& language) {
  for (const auto& [chromium, model] :
       {std::pair{"zh-CN", "zh-Hans"}, std::pair{"zh", "zh-Hans"},
        std::pair{"zh-TW", "zh-Hant"}, std::pair{"zh-HK", "zh-Hant"},
        std::pair{"iw", "he"}, std::pair{"no", "nb"}, std::pair{"fil", "tl"}}) {
    if (language == chromium) {
      return model;
    }
  }
  return language.substr(0, language.find('-'));
}

void RunInFrame(content::RenderFrameHost* frame,
                const std::u16string& script,
                content::RenderFrameHost::JavaScriptResultCallback callback) {
  frame->ExecuteJavaScriptInIsolatedWorld(script, std::move(callback),
                                          ISOLATED_WORLD_ID_CHROME_INTERNAL);
}

content::RenderFrameHost* LiveFrame(content::GlobalRenderFrameHostId id) {
  content::RenderFrameHost* frame = content::RenderFrameHost::FromID(id);
  return frame && frame->IsRenderFrameLive() && frame->IsActive() ? frame
                                                                  : nullptr;
}

}  // namespace

PageTranslator::PageTranslator(content::WebContents* contents)
    : content::WebContentsObserver(contents),
      content::WebContentsUserData<PageTranslator>(*contents) {}

PageTranslator::~PageTranslator() = default;

WEB_CONTENTS_USER_DATA_KEY_IMPL(PageTranslator);

void PageTranslator::Install() {
  translate::ContentTranslateDriver::SetKiteTranslator(
      base::BindRepeating([](content::WebContents* contents,
                             const std::string& from, const std::string& to,
                             Done done) {
        PageTranslator::CreateForWebContents(contents);
        PageTranslator::FromWebContents(contents)->Start(from, to,
                                                         std::move(done));
      }),
      base::BindRepeating([](content::WebContents* contents) {
        if (auto* translator = PageTranslator::FromWebContents(contents)) {
          translator->Revert();
        }
      }));
}

void PageTranslator::Start(const std::string& from,
                           const std::string& to,
                           Done done) {
  Revert();
  done_ = std::move(done);
  to_ = to;
  const std::string source = ModelLanguage(from);
  if (source.empty() || source == "und") {
    Finish(TranslateErrors::UNKNOWN_LANGUAGE);
    return;
  }
  const std::optional<TranslatorSteps> steps =
      TranslatorService::StepsFor(source, ModelLanguage(to));
  if (!steps) {
    Finish(source == ModelLanguage(to) ? TranslateErrors::IDENTICAL_LANGUAGES
                                       : TranslateErrors::UNSUPPORTED_LANGUAGE);
    return;
  }
  steps_ = *steps;
  TranslatorService::For(
      Profile::FromBrowserContext(web_contents()->GetBrowserContext()))
      .Prepare(steps_, base::BindOnce(&PageTranslator::OnPrepared,
                                      weak_factory_.GetWeakPtr(), run_));
}

void PageTranslator::OnPrepared(int run, bool ready) {
  if (run != run_) {
    return;
  }
  if (!ready) {
    Finish(TranslateErrors::NETWORK);
    return;
  }
  LookForFrames(run);
}

void PageTranslator::LookForFrames(int run) {
  if (run != run_) {
    return;
  }
  const std::u16string start = base::StrCat(
      {base::UTF8ToUTF16(std::string_view(kTranslatorPageScript)), u"\nkiteTranslate.start(",
       base::UTF8ToUTF16(base::GetQuotedJSONString(to_)), u",",
       base::i18n::GetTextDirectionForLocale(to_.c_str()) == base::i18n::RIGHT_TO_LEFT
           ? u"'rtl'"
           : u"'ltr'",
       u");"});
  web_contents()->GetPrimaryMainFrame()->ForEachRenderFrameHost(
      [this, run, &start](content::RenderFrameHost* frame) {
        const GURL& address = frame->GetLastCommittedURL();
        if (frame->IsRenderFrameLive() &&
            (address.SchemeIsHTTPOrHTTPS() || address.SchemeIsFile()) &&
            frames_.insert(frame->GetGlobalId()).second) {
          RunInFrame(frame, start, base::NullCallback());
          AskFrame(run, frame->GetGlobalId());
        }
      });
  if (!frames_.contains(web_contents()->GetPrimaryMainFrame()->GetGlobalId())) {
    Finish(TranslateErrors::TRANSLATION_ERROR);
  }
}

void PageTranslator::AskFrame(int run, content::GlobalRenderFrameHostId id) {
  if (run != run_) {
    return;
  }
  content::RenderFrameHost* frame = LiveFrame(id);
  if (!frame) {
    frames_.erase(id);
    return;
  }
  RunInFrame(frame, u"globalThis.kiteTranslate?.next() ?? ''",
             base::BindOnce(&PageTranslator::OnBlocks,
                            weak_factory_.GetWeakPtr(), run, id));
}

void PageTranslator::OnBlocks(int run,
                              content::GlobalRenderFrameHostId id,
                              base::Value blocks) {
  if (run != run_) {
    return;
  }
  if (blocks.is_string() && !blocks.GetString().empty()) {
    TranslatorService::For(
        Profile::FromBrowserContext(web_contents()->GetBrowserContext()))
        .Translate(steps_, blocks.GetString(),
                   base::BindOnce(&PageTranslator::OnTranslated,
                                  weak_factory_.GetWeakPtr(), run, id));
    return;
  }
  const bool is_main =
      web_contents()->GetPrimaryMainFrame()->GetGlobalId() == id;
  if (is_main) {
    Finish(TranslateErrors::NONE);
  }
  base::SequencedTaskRunner::GetCurrentDefault()->PostDelayedTask(
      FROM_HERE,
      base::BindOnce(
          [](base::WeakPtr<PageTranslator> translator, int run,
             content::GlobalRenderFrameHostId id, bool is_main) {
            if (translator && is_main) {
              translator->LookForFrames(run);
            }
            if (translator) {
              translator->AskFrame(run, id);
            }
          },
          weak_factory_.GetWeakPtr(), run, id, is_main),
      web_contents()->GetVisibility() == content::Visibility::VISIBLE
          ? kLookAgain
          : kLookAgainHidden);
}

void PageTranslator::OnTranslated(int run,
                                  content::GlobalRenderFrameHostId id,
                                  std::optional<std::string> blocks) {
  if (run != run_) {
    return;
  }
  content::RenderFrameHost* frame = LiveFrame(id);
  if (!blocks) {
    Finish(TranslateErrors::TRANSLATION_ERROR);
    return;
  }
  if (!frame) {
    frames_.erase(id);
    return;
  }
  RunInFrame(frame,
             base::StrCat({u"globalThis.kiteTranslate?.put(",
                           base::UTF8ToUTF16(base::GetQuotedJSONString(*blocks)),
                           u")"}),
             base::BindOnce(&PageTranslator::OnPlaced,
                            weak_factory_.GetWeakPtr(), run, id));
}

void PageTranslator::OnPlaced(int run,
                              content::GlobalRenderFrameHostId id,
                              base::Value result) {
  if (run != run_) {
    return;
  }
  if (web_contents()->GetPrimaryMainFrame()->GetGlobalId() == id) {
    Finish(TranslateErrors::NONE);
  }
  AskFrame(run, id);
}

void PageTranslator::Finish(TranslateErrors error) {
  if (done_) {
    std::move(done_).Run(error);
  }
}

void PageTranslator::Revert() {
  for (const content::GlobalRenderFrameHostId& id : frames_) {
    if (content::RenderFrameHost* frame = LiveFrame(id)) {
      RunInFrame(frame, u"globalThis.kiteTranslate?.revert()",
                 base::NullCallback());
    }
  }
  Forget();
}

void PageTranslator::PrimaryPageChanged(content::Page& page) {
  Forget();
}

void PageTranslator::Forget() {
  ++run_;
  frames_.clear();
  done_.Reset();
}

}  // namespace kite
