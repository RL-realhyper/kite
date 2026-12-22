#include "chrome/browser/kite/screenshot_tool.h"

#include <memory>
#include <string_view>
#include <utility>

#include "base/functional/bind.h"
#include "base/functional/callback_helpers.h"
#include "base/location.h"
#include "base/strings/strcat.h"
#include "base/strings/stringprintf.h"
#include "base/strings/utf_string_conversions.h"
#include "base/task/bind_post_task.h"
#include "base/task/task_traits.h"
#include "base/task/thread_pool.h"
#include "base/time/time.h"
#include "build/build_config.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/common/chrome_isolated_world_ids.h"
#include "chrome/grit/kite_shield_resources.h"
#include "components/download/public/common/download_url_parameters.h"
#include "components/prefs/pref_service.h"
#include "components/viz/common/frame_sinks/copy_output_result.h"
#include "content/public/browser/browser_context.h"
#include "content/public/browser/download_manager.h"
#include "content/public/browser/download_request_utils.h"
#include "content/public/browser/render_frame_host.h"
#include "content/public/browser/web_contents.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "third_party/skia/include/core/SkBitmap.h"
#include "ui/base/clipboard/clipboard_buffer.h"
#include "ui/base/clipboard/scoped_clipboard_writer.h"
#include "ui/base/resource/resource_bundle.h"
#include "ui/base/webui/web_ui_util.h"
#include "ui/gfx/geometry/rect.h"
#include "ui/gfx/geometry/rect_conversions.h"
#include "ui/gfx/geometry/rect_f.h"
#include "ui/gfx/geometry/size.h"
#include "ui/gfx/geometry/size_conversions.h"
#include "url/gurl.h"

namespace kite {

namespace {

constexpr base::TimeDelta kAskEvery = base::Milliseconds(120);
constexpr base::TimeDelta kLongestWait = base::Seconds(5);

constexpr net::NetworkTrafficAnnotationTag kSaved =
    net::DefineNetworkTrafficAnnotation("kite_screenshot", R"(
        semantics {
          sender: "Kite screenshot tool"
          description: "Saves a picture of the page to the downloads folder. Nothing is sent."
          trigger: "The user takes a screenshot and chooses Save."
          data: "None."
          destination: LOCAL
        }
        policy {
          cookies_allowed: NO
          setting: "Only runs when the user takes a screenshot."
          policy_exception_justification: "Nothing leaves the device."
        })");

void Run(content::WebContents* contents,
         const std::string& script,
         content::RenderFrameHost::JavaScriptResultCallback callback) {
  content::RenderFrameHost* frame = contents->GetPrimaryMainFrame();
  if (frame->IsRenderFrameLive()) {
    frame->ExecuteJavaScriptInIsolatedWorld(base::UTF8ToUTF16(script),
                                            std::move(callback),
                                            ISOLATED_WORLD_ID_CHROME_INTERNAL);
  }
}

bool UsesOled(content::WebContents* contents) {
  const std::string* theme =
      Profile::FromBrowserContext(contents->GetBrowserContext())
          ->GetPrefs()
          ->GetDict("kite.ui")
          .FindString("appearance.theme");
  return theme && *theme == "oled";
}

std::u16string FileName() {
  base::Time::Exploded now;
  base::Time::Now().LocalExplode(&now);
  return base::UTF8ToUTF16(base::StringPrintf(
      "Screenshot %04d-%02d-%02d %02d.%02d.%02d.png", now.year, now.month,
      now.day_of_month, now.hour, now.minute, now.second));
}

gfx::Rect PartOf(content::RenderWidgetHostView* view,
                 const base::DictValue& area) {
  const gfx::Size page = view->GetViewBounds().size();
#if BUILDFLAG(IS_ANDROID)
  const float across = page.width() * view->GetDeviceScaleFactor();
  const float down = across;
  const gfx::Size whole =
      gfx::ScaleToCeiledSize(page, view->GetDeviceScaleFactor());
#else
  const float across = page.width();
  const float down = page.height();
  const gfx::Size whole = page;
#endif
  const float left = area.FindDouble("left").value_or(0) * across;
  const float top = area.FindDouble("top").value_or(0) * down;
  const float right = area.FindDouble("right").value_or(0) * across;
  const float bottom = area.FindDouble("bottom").value_or(0) * down;
  gfx::Rect part =
      gfx::ToNearestRect(gfx::RectF(left, top, right - left, bottom - top));
  part.Intersect(gfx::Rect(whole));
  return part;
}

std::string AddressOf(SkBitmap picture) {
  return webui::GetBitmapDataUrl(picture);
}

}  // namespace

ScreenshotTool::ScreenshotTool(content::WebContents* contents)
    : content::WebContentsObserver(contents),
      content::WebContentsUserData<ScreenshotTool>(*contents) {}

ScreenshotTool::~ScreenshotTool() = default;

void ScreenshotTool::Start(content::WebContents* contents) {
  if (!contents) {
    return;
  }
  CreateForWebContents(contents);
  FromWebContents(contents)->Open();
}

void ScreenshotTool::PrimaryPageChanged(content::Page& page) {
  asking_.Stop();
}

void ScreenshotTool::Open() {
  web_contents()->Focus();
  Run(web_contents(),
      base::StrCat({ui::ResourceBundle::GetSharedInstance()
                        .GetRawDataResource(IDR_KITE_SHIELD_CAPTURE),
                    "({oled:", UsesOled(web_contents()) ? "true" : "false",
                    ",phone:", BUILDFLAG(IS_ANDROID) ? "true" : "false",
                    "})"}),
      base::NullCallback());
  asking_.Start(
      FROM_HERE, kAskEvery,
      base::BindRepeating(&ScreenshotTool::Ask, base::Unretained(this)));
}

void ScreenshotTool::Ask() {
  if (!web_contents()->GetPrimaryMainFrame()->IsRenderFrameLive()) {
    asking_.Stop();
    return;
  }
  Run(web_contents(), "globalThis.kiteCapture?.take()",
      base::BindOnce(&ScreenshotTool::OnAnswer, weak_factory_.GetWeakPtr()));
}

void ScreenshotTool::OnAnswer(base::Value answer) {
  if (!answer.is_dict() || !asking_.IsRunning()) {
    asking_.Stop();
    return;
  }
  const base::DictValue& said = answer.GetDict();
  if (const std::string* text = said.FindString("text")) {
    ui::ScopedClipboardWriter(ui::ClipboardBuffer::kCopyPaste)
        .WriteText(base::UTF8ToUTF16(*text));
  } else if (const std::string* use = said.FindString("picture")) {
    TakePicture(*use == "save", said);
  } else if (!said.FindBool("open").value_or(false)) {
    asking_.Stop();
  }
}

void ScreenshotTool::TakePicture(bool save, const base::DictValue& area) {
  content::RenderWidgetHostView* view =
      web_contents()->GetRenderWidgetHostView();
  if (!view) {
    Finish(false);
    return;
  }
  const gfx::Rect part = PartOf(view, area);
  if (part.IsEmpty()) {
    Finish(false);
    return;
  }
  view->CopyFromSurface(part, gfx::Size(), kLongestWait,
                        base::BindPostTaskToCurrentDefault(base::BindOnce(
                            &ScreenshotTool::OnPicture,
                            weak_factory_.GetWeakPtr(), save)));
}

void ScreenshotTool::OnPicture(bool save,
                               const content::CopyFromSurfaceResult& picture) {
  if (!picture.has_value() || picture->bitmap.drawsNothing()) {
    Finish(false);
    return;
  }
  if (!save) {
    ui::ScopedClipboardWriter(ui::ClipboardBuffer::kCopyPaste)
        .WriteImage(picture->bitmap);
    Finish(true);
    return;
  }
  base::ThreadPool::PostTaskAndReplyWithResult(
      FROM_HERE, {base::TaskPriority::USER_VISIBLE},
      base::BindOnce(&AddressOf, picture->bitmap),
      base::BindOnce(&ScreenshotTool::Save, weak_factory_.GetWeakPtr()));
}

void ScreenshotTool::Save(std::string address) {
  std::unique_ptr<download::DownloadUrlParameters> file =
      content::DownloadRequestUtils::CreateDownloadForWebContentsMainFrame(
          web_contents(), GURL(address), kSaved);
  file->set_suggested_name(FileName());
  web_contents()->GetBrowserContext()->GetDownloadManager()->DownloadUrl(
      std::move(file));
  Finish(true);
}

void ScreenshotTool::Finish(bool worked) {
  Run(web_contents(),
      base::StrCat({"globalThis.kiteCapture?.finish(",
                    worked ? "true" : "false", ")"}),
      base::NullCallback());
}

WEB_CONTENTS_USER_DATA_KEY_IMPL(ScreenshotTool);

}  // namespace kite
