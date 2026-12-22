#include "chrome/browser/kite/kite_card.h"

#include <utility>

#include "base/memory/raw_ptr.h"
#include "base/strings/strcat.h"
#include "base/strings/string_util.h"
#include "build/build_config.h"
#include "cc/paint/paint_flags.h"
#include "chrome/app/vector_icons/vector_icons.h"
#include "components/url_formatter/elide_url.h"
#include "skia/ext/font_utils.h"
#include "third_party/skia/include/core/SkColor.h"
#include "ui/base/metadata/metadata_header_macros.h"
#include "ui/base/metadata/metadata_impl_macros.h"
#include "ui/base/models/image_model.h"
#include "ui/color/color_id.h"
#include "ui/color/color_provider.h"
#include "ui/gfx/canvas.h"
#include "ui/gfx/font.h"
#include "ui/gfx/font_list.h"
#include "ui/gfx/geometry/insets.h"
#include "ui/gfx/geometry/point.h"
#include "ui/gfx/geometry/rect_f.h"
#include "ui/gfx/geometry/size.h"
#include "ui/gfx/image/image_skia.h"
#include "ui/gfx/paint_vector_icon.h"
#include "ui/gfx/skia_paint_util.h"
#include "ui/gfx/text_constants.h"
#include "ui/gfx/vector_icon_types.h"
#include "ui/views/accessibility/view_accessibility.h"
#include "ui/views/controls/button/toggle_button.h"
#include "ui/views/controls/image_view.h"
#include "ui/views/controls/label.h"
#include "ui/views/layout/box_layout.h"
#include "ui/views/layout/box_layout_view.h"
#include "ui/views/view.h"
#include "url/gurl.h"
#include "url/origin.h"

namespace kite {

namespace {

constexpr int kTileCorner = 18;
constexpr int kTitleSize = 27;
constexpr int kNotePicture = 46;
constexpr int kNoteTitleGrowth = 2;
constexpr int kLongestName = 60;

gfx::FontList NoteFont() {
  return gfx::FontList()
      .DeriveWithSizeDelta(kNoteTitleGrowth)
      .DeriveWithWeight(gfx::Font::Weight::SEMIBOLD);
}

gfx::FontList TitleFont() {
#if BUILDFLAG(IS_MAC)
  return gfx::FontList().DeriveWithSizeDelta(kTitleSize -
                                             gfx::FontList().GetFontSize());
#else
  return gfx::FontList(gfx::Font(skia::kKiteSerifName, kTitleSize));
#endif
}

class Tile : public views::View {
  METADATA_HEADER(Tile, views::View)

 public:
  Tile(const gfx::VectorIcon& icon, int size)
      : icon_(gfx::CreateVectorIcon(icon, size * 7 / 15, SK_ColorWHITE)) {
    SetPreferredSize(gfx::Size(size, size));
    GetViewAccessibility().SetIsIgnored(true);
  }

  void OnPaint(gfx::Canvas* canvas) override {
    cc::PaintFlags sky;
    sky.setAntiAlias(true);
    sky.setShader(gfx::CreateGradientShader(
        gfx::Point(), gfx::Point(width() / 3, height()),
        SkColorSetRGB(0x6F, 0xB1, 0xFF), SkColorSetRGB(0x2F, 0x6B, 0xFF)));
    canvas->DrawRoundRect(gfx::RectF(GetLocalBounds()),
                          kTileCorner * width() / kCardPicture, sky);
    canvas->DrawImageInt(icon_, (width() - icon_.width()) / 2,
                         (height() - icon_.height()) / 2);
  }

 private:
  const gfx::ImageSkia icon_;
};

BEGIN_METADATA(Tile)
END_METADATA

class Option : public views::BoxLayoutView {
  METADATA_HEADER(Option, views::BoxLayoutView)

 public:
  explicit Option(const std::u16string& text) {
    SetInsideBorderInsets(gfx::Insets::VH(12, 16));
    SetBetweenChildSpacing(14);
    SetCrossAxisAlignment(views::BoxLayout::CrossAxisAlignment::kCenter);
    views::Label* label = AddChildView(std::make_unique<views::Label>(text));
    label->SetMultiLine(true);
    label->SetHorizontalAlignment(gfx::ALIGN_LEFT);
    label->SetAutoColorReadabilityEnabled(false);
    SetFlexForView(label, 1);
    toggle_ = AddChildView(std::make_unique<views::ToggleButton>());
    toggle_->GetViewAccessibility().SetName(text);
  }

  ~Option() override { toggle_ = nullptr; }

  views::ToggleButton* toggle() { return toggle_; }

  void OnPaintBackground(gfx::Canvas* canvas) override {
    cc::PaintFlags fill;
    fill.setAntiAlias(true);
    fill.setColor(SkColorSetA(
        GetColorProvider()->GetColor(ui::kColorSysOnSurface), 0x0E));
    canvas->DrawRoundRect(gfx::RectF(GetLocalBounds()), kTileCorner, fill);
  }

 private:
  raw_ptr<views::ToggleButton> toggle_ = nullptr;
};

BEGIN_METADATA(Option)
END_METADATA

std::unique_ptr<views::View> WithWords(std::unique_ptr<views::View> picture,
                                       const std::u16string& title,
                                       const std::u16string& detail,
                                       const gfx::FontList& title_font) {
  auto top = std::make_unique<views::BoxLayoutView>();
  top->SetBetweenChildSpacing(16);
  top->SetCrossAxisAlignment(views::BoxLayout::CrossAxisAlignment::kCenter);
  top->AddChildView(std::move(picture));
  auto words = std::make_unique<views::BoxLayoutView>();
  words->SetOrientation(views::BoxLayout::Orientation::kVertical);
  words->SetCrossAxisAlignment(views::BoxLayout::CrossAxisAlignment::kStretch);
  words->SetBetweenChildSpacing(4);
  views::Label* heading =
      words->AddChildView(std::make_unique<views::Label>(title));
  heading->SetFontList(title_font);
  heading->SetEnabledColor(ui::kColorSysOnSurface);
  heading->SetMaxLines(2);
  views::Label* line =
      words->AddChildView(std::make_unique<views::Label>(detail));
  line->SetEnabledColor(ui::kColorSysOnSurfaceSubtle);
  line->SetMaxLines(4);
  for (views::Label* label : {heading, line}) {
    label->SetMultiLine(true);
    label->SetHorizontalAlignment(gfx::ALIGN_LEFT);
    label->SetAutoColorReadabilityEnabled(false);
  }
  views::View* column = top->AddChildView(std::move(words));
  top->SetFlexForView(column, 1);
  return top;
}

std::u16string OwnWindow(const GURL& address) {
  return base::StrCat(
      {u"Opens ",
       url_formatter::FormatOriginForSecurityDisplay(
           url::Origin::Create(address),
           url_formatter::SchemeDisplay::OMIT_HTTP_AND_HTTPS),
       u" in its own window, without tabs."});
}

}  // namespace

std::unique_ptr<views::View> CreateCard() {
  auto card = std::make_unique<views::BoxLayoutView>();
  card->SetOrientation(views::BoxLayout::Orientation::kVertical);
  card->SetCrossAxisAlignment(views::BoxLayout::CrossAxisAlignment::kStretch);
  card->SetBetweenChildSpacing(18);
  return card;
}

std::unique_ptr<views::View> CreateCardTop(const gfx::VectorIcon& icon,
                                           const std::u16string& title,
                                           const std::u16string& detail) {
  return WithWords(std::make_unique<Tile>(icon, kCardPicture), title, detail,
                   TitleFont());
}

std::unique_ptr<views::View> CreateInstallTop(const gfx::ImageSkia& picture,
                                              const std::u16string& name,
                                              const GURL& address) {
  auto image = std::make_unique<views::ImageView>();
  image->SetImage(ui::ImageModel::FromImageSkia(picture));
  image->SetImageSize(gfx::Size(kCardPicture, kCardPicture));
  std::u16string short_name;
  base::TrimWhitespace(name, base::TRIM_ALL, &short_name);
  if (short_name.size() > kLongestName) {
    short_name = base::StrCat({short_name.substr(0, kLongestName), u"…"});
  }
  return WithWords(std::move(image), base::StrCat({u"Install ", short_name}),
                   OwnWindow(address), TitleFont());
}

std::unique_ptr<views::View> CreateInstallTop(const GURL& address) {
  return CreateCardTop(kKiteWindowIcon, u"Install this page as an app",
                       OwnWindow(address));
}

std::unique_ptr<views::View> CreateNote(const gfx::VectorIcon& icon,
                                        const std::u16string& title,
                                        const std::u16string& detail) {
  return WithWords(std::make_unique<Tile>(icon, kNotePicture), title, detail,
                   NoteFont());
}

views::ToggleButton* AddCardOption(views::View* card,
                                   const std::u16string& label) {
  return card->AddChildView(std::make_unique<Option>(label))->toggle();
}

}  // namespace kite
