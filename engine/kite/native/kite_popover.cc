#include "chrome/browser/kite/kite_popover.h"

#include <algorithm>
#include <functional>
#include <map>
#include <memory>
#include <string>
#include <utility>
#include <vector>

#include "base/functional/bind.h"
#include "base/location.h"
#include "base/memory/raw_ptr.h"
#include "base/memory/weak_ptr.h"
#include "base/no_destructor.h"
#include "base/strings/strcat.h"
#include "base/task/single_thread_task_runner.h"
#include "base/time/time.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/views/frame/browser_view.h"
#include "chrome/browser/ui/views/frame/tab_strip_region_view.h"
#include "chrome/browser/ui/views/toolbar/toolbar_view.h"
#include "chrome/browser/ui/webui/webui_embedding_context.h"
#include "content/public/browser/web_contents.h"
#include "third_party/skia/include/core/SkColor.h"
#include "ui/base/mojom/dialog_button.mojom.h"
#include "ui/color/color_id.h"
#include "ui/color/color_provider.h"
#include "ui/gfx/geometry/insets.h"
#include "ui/gfx/geometry/rounded_corners_f.h"
#include "ui/gfx/geometry/size.h"
#include "ui/views/bubble/bubble_border.h"
#include "ui/views/bubble/bubble_dialog_delegate_view.h"
#include "ui/views/bubble/bubble_frame_view.h"
#include "ui/views/controls/native/native_view_host.h"
#include "ui/views/controls/webview/web_contents_set_background_color.h"
#include "ui/views/controls/webview/webview.h"
#include "ui/views/view.h"
#include "ui/views/view_tracker.h"
#include "ui/views/widget/widget.h"
#include "url/gurl.h"

namespace kite {

namespace {

constexpr int kWidth = 400;
constexpr int kFirstHeight = 380;
constexpr int kLeastHeight = 80;
constexpr int kMostHeight = 760;
constexpr int kCorner = 26;
constexpr int kAroundCard = 110;
constexpr base::TimeDelta kSameClick = base::Milliseconds(350);

struct Anchor {
  base::WeakPtr<BrowserWindowInterface> browser;
  std::string name;
  std::unique_ptr<views::ViewTracker> button;
};

std::vector<Anchor>& Anchors() {
  static base::NoDestructor<std::vector<Anchor>> anchors;
  std::erase_if(*anchors, [](const Anchor& anchor) {
    return !anchor.browser || !anchor.button->view();
  });
  return *anchors;
}

views::View* ButtonFor(BrowserWindowInterface* browser,
                       std::string_view name) {
  for (const Anchor& anchor : Anchors()) {
    if (anchor.browser.get() == browser && anchor.name == name &&
        anchor.button->view()->IsDrawn()) {
      return anchor.button->view();
    }
  }
  return nullptr;
}

std::map<std::string, int, std::less<>>& Heights() {
  static base::NoDestructor<std::map<std::string, int, std::less<>>> heights(
      {{"shield", 320}, {"vpn", 480}, {"downloads", 440}, {"workspaces", 260}});
  return *heights;
}

int HeightOf(const std::string& name) {
  const auto found = Heights().find(name);
  return found == Heights().end() ? kFirstHeight : found->second;
}

class Popover {
 public:
  Popover(BrowserWindowInterface* browser,
          std::string name,
          views::View* button,
          views::BubbleBorder::Arrow arrow)
      : browser_(browser->GetWeakPtr()),
        name_(std::move(name)),
        bubble_(std::make_unique<views::BubbleDialogDelegate>(button, arrow)) {
    const BrowserView* window = BrowserView::GetBrowserViewForBrowser(browser);
    if (window && window->tab_strip_view()) {
      sidebar_ = window->tab_strip_view()->GetExpandOnHoverLock(
          ExpandOnHoverLockType::kKeepCurrentState);
    }
    auto page = std::make_unique<views::WebView>(browser->GetProfile());
    webui::SetBrowserWindowInterface(page->GetWebContents(), browser);
    page->set_allow_accelerators_deprecated(true);
    page->SetPreferredSize(gfx::Size(kWidth, Fitting(HeightOf(name_))));
    page_ = page.get();
    bubble_->SetContentsView(std::move(page));
    bubble_->SetInitiallyFocusedView(page_);
    bubble_->SetButtons(static_cast<int>(ui::mojom::DialogButton::kNone));
    bubble_->SetShowTitle(false);
    bubble_->SetShowCloseButton(false);
    bubble_->SetAccessibleTitle(u"Kite");
    bubble_->SetBackgroundColor(ui::kColorSysBase);
    bubble_->set_margins(gfx::Insets());
    bubble_->set_corner_radius(kCorner);
    widget_ = views::BubbleDialogDelegate::CreateBubble(
        bubble_.get(),
        base::BindOnce(&Popover::OnClosed, base::Unretained(this)));
    page_->holder()->SetNativeViewCornerRadii(gfx::RoundedCornersF(kCorner));
    const bool glass = bubble_->GetBubbleFrameView()->has_glass();
    if (glass) {
      views::WebContentsSetBackgroundColor::CreateForWebContentsWithColor(
          page_->GetWebContents(), SK_ColorTRANSPARENT);
    } else {
      page_->GetWebContents()->SetPageBaseBackgroundColor(
          widget_->GetColorProvider()->GetColor(ui::kColorSysBase));
    }
    page_->LoadInitialURL(GURL(base::StrCat(
        {"chrome://kite/panel#", name_, glass ? "&glass" : ""})));
    widget_->Show();
    page_->RequestFocus();
  }

  Popover(const Popover&) = delete;
  Popover& operator=(const Popover&) = delete;

  ~Popover() {
    page_ = nullptr;
    widget_.reset();
  }

  bool BelongsTo(BrowserWindowInterface* browser) const {
    return browser_.get() == browser;
  }

  const std::string& name() const { return name_; }

  int Fitting(int height) const {
    const BrowserView* window =
        browser_ ? BrowserView::GetBrowserViewForBrowser(browser_.get())
                 : nullptr;
    const int room = window ? window->height() - kAroundCard : kMostHeight;
    return std::clamp(height, kLeastHeight,
                      std::clamp(room, kFirstHeight, kMostHeight));
  }

  void Resize(int height) {
    if (closed_) {
      return;
    }
    const int fitting = Fitting(height);
    if (fitting == page_->GetPreferredSize().height()) {
      return;
    }
    Heights()[name_] = fitting;
    page_->SetPreferredSize(gfx::Size(kWidth, fitting));
    bubble_->SizeToContents();
  }

  void Close() {
    if (!closed_) {
      widget_->Close();
    }
  }

 private:
  void OnClosed(views::Widget::ClosedReason reason);

  const base::WeakPtr<BrowserWindowInterface> browser_;
  const std::string name_;
  bool closed_ = false;
  std::unique_ptr<views::BubbleDialogDelegate> bubble_;
  std::unique_ptr<views::Widget> widget_;
  raw_ptr<views::WebView> page_ = nullptr;
  std::unique_ptr<ExpandOnHoverLock> sidebar_;
};

struct LastClosed {
  base::WeakPtr<BrowserWindowInterface> browser;
  std::string name;
  base::TimeTicks time;
};

LastClosed& Last() {
  static base::NoDestructor<LastClosed> last;
  return *last;
}

std::unique_ptr<Popover>& Current() {
  static base::NoDestructor<std::unique_ptr<Popover>> current;
  return *current;
}

void Popover::OnClosed(views::Widget::ClosedReason reason) {
  closed_ = true;
  Last() = {browser_, name_, base::TimeTicks::Now()};
  sidebar_.reset();
  widget_->Hide();
  if (Current().get() == this) {
    base::SingleThreadTaskRunner::GetCurrentDefault()->DeleteSoon(
        FROM_HERE, std::move(Current()));
  }
}

bool WasJustClosed(BrowserWindowInterface* browser, std::string_view name) {
  const LastClosed& last = Last();
  return last.browser.get() == browser && last.name == name &&
         base::TimeTicks::Now() - last.time < kSameClick;
}

}  // namespace

void AnchorPopover(BrowserWindowInterface* browser,
                   std::string_view name,
                   views::View* button) {
  Anchors().push_back({browser->GetWeakPtr(), std::string(name),
                       std::make_unique<views::ViewTracker>(button)});
}

void TogglePopover(BrowserWindowInterface* browser, std::string_view name) {
  if (WasJustClosed(browser, name)) {
    return;
  }
  const bool was_open = IsPopoverOpen(browser, name);
  if (Current()) {
    Current()->Close();
  }
  if (was_open) {
    return;
  }
  BrowserView* window = BrowserView::GetBrowserViewForBrowser(browser);
  if (!window) {
    return;
  }
  views::View* button = ButtonFor(browser, name);
  if (!button) {
    button = window->toolbar();
  }
  const int middle = window->GetBoundsInScreen().CenterPoint().x();
  const bool on_the_left =
      button != window->toolbar() &&
      button->GetBoundsInScreen().CenterPoint().x() < middle;
  Current() = std::make_unique<Popover>(
      browser, std::string(name), button,
      on_the_left ? views::BubbleBorder::TOP_LEFT
                  : views::BubbleBorder::TOP_RIGHT);
}

bool IsPopoverOpen(BrowserWindowInterface* browser, std::string_view name) {
  return Current() && Current()->BelongsTo(browser) &&
         Current()->name() == name;
}

void ResizePopover(BrowserWindowInterface* browser, int height) {
  if (Current() && Current()->BelongsTo(browser)) {
    Current()->Resize(height);
  }
}

void ClosePopover(BrowserWindowInterface* browser) {
  if (Current() && Current()->BelongsTo(browser)) {
    Current()->Close();
  }
}

}  // namespace kite
