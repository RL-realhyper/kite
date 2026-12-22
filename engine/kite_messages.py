import re

import kite_features as features

BARS = "chrome/browser/ui/views/infobars"
TOAST = "chrome/browser/ui/toasts/toast_view.cc"
PAGE_NOTE = "chrome/browser/ui/views/page_info/page_info_bubble_view.cc"

BAR_SHAPE = "  layer()->SetMasksToBounds(true);\n"
BAR_ROUND = """  layer()->SetRoundedCornerRadius(gfx::RoundedCornersF(kMessageCorner));
  layer()->SetIsFastRoundedCorner(true);
"""
BAR_ICON = "const int kInfobarIconSize = 24;\n"
BAR_SIZES = """const int kInfobarIconSize = 20;
constexpr float kMessageCorner = 16.0f;
constexpr float kMessageDrop = 8.0f;
"""
BAR_CENTRED = "  primary_space->SetProperty(views::kFlexBehaviorKey, kSpacerFlex);\n"
BAR_BALANCED = """  const int right_side_width =
      right_side_container_->GetPreferredSize().width();
"""
BAR_WORDS = """  content_container_->SetProperty(
      views::kFlexBehaviorKey,
      views::FlexSpecification(views::MinimumFlexSizeRule::kScaleToZero,
                               views::MaximumFlexSizeRule::kPreferred)
          .WithWeight(0));
"""
BAR_WIDE_WORDS = """  content_container_->SetProperty(
      views::kFlexBehaviorKey,
      views::FlexSpecification(views::MinimumFlexSizeRule::kScaleToZero,
                               views::MaximumFlexSizeRule::kUnbounded)
          .WithWeight(1));
"""
BAR_SPACER = "  right_spacer_->SetProperty(views::kFlexBehaviorKey, kSpacerFlex);\n"
BAR_SHOWN = """  SetFocusManager(GetFocusManager());

  NotifyAccessibilityEventDeprecated(ax::mojom::Event::kAlert, true);
"""
BAR_DROPS = """  if (animate && gfx::Animation::ShouldRenderRichAnimation()) {
    layer()->SetOpacity(0.0f);
    layer()->SetTransform(gfx::Transform::MakeTranslation(0, -kMessageDrop));
    views::AnimationBuilder()
        .SetPreemptionStrategy(
            ui::LayerAnimator::IMMEDIATELY_ANIMATE_TO_NEW_TARGET)
        .Once()
        .SetDuration(base::Milliseconds(320))
        .SetOpacity(this, 1.0f, gfx::Tween::LINEAR_OUT_SLOW_IN)
        .SetTransform(this, gfx::Transform(), gfx::Tween::FAST_OUT_SLOW_IN_3);
  }
"""
LABEL_FITS = """      views::FlexSpecification(views::MinimumFlexSizeRule::kScaleToZero,
                               views::MaximumFlexSizeRule::kPreferred)
          .WithWeight(1));
  return message_label;
"""
LABEL_FILLS = """      views::FlexSpecification(views::MinimumFlexSizeRule::kScaleToZero,
                               views::MaximumFlexSizeRule::kUnbounded)
          .WithWeight(1));
  return message_label;
"""

STACK_LINE = "constexpr int kSeparatorHeightDip = 1;\n"
STACK_SPACE = "constexpr int kMessageSide = 12;\nconstexpr int kMessageGap = 8;\n"
STACK_SHADOW = "  content_shadow_ = AddChildView(std::make_unique<ContentShadow>());\n"
STACK_COLOR = """  SetBackground(
      views::CreateSolidBackground(kColorInfoBarContentAreaSeparator));
"""
STACK_PLACE = """    // Do not add separator dip if it's the first infobar. The first infobar
    // should be flush with the top of InfoBarContainerView.
    int add_separator_height =
        (child == children().front()) ? 0 : kSeparatorHeightDip;
    child->SetBounds(0, top + add_separator_height, width(), height);
    return child->bounds().bottom();
"""
STACK_PLACE_CARDS = """    child->SetBounds(kMessageSide, top,
                     std::max(0, width() - 2 * kMessageSide), height);
    return child->bounds().bottom() + std::min(kMessageGap, height);
"""
STACK_SIZE_CAPTURE = "  const auto enlarge_size = [this](const gfx::Size& size, const View* child) {\n"
STACK_SIZE = """    int add_separator_height =
        (child == children().front()) ? 0 : kSeparatorHeightDip;
    return gfx::Size(
        std::max(size.width(), child_size.width()),
        size.height() + child_size.height() + add_separator_height);
"""
STACK_SIZE_CARDS = """    return gfx::Size(std::max(size.width(), child_size.width()),
                     size.height() + child_size.height() +
                         std::min(kMessageGap, child_size.height()));
"""

TOAST_MOVES = """constexpr int kAnimationHeightOffset = 50;
constexpr float kAnimationHeightScale = 0.5;
"""
TOAST_DROPS = """constexpr int kAnimationHeightOffset = 10;
constexpr float kAnimationHeightScale = 0.94f;
constexpr int kSpaceBelowToast = 28;
"""
TOAST_SCALES = """  transform.Translate(0,
                      bounds.CenterPoint().y() * (1 - kAnimationHeightScale));
  transform.Scale(1, kAnimationHeightScale);
"""
TOAST_SCALES_EVENLY = """  transform.Translate(bounds.width() / 2.0f * (1 - kAnimationHeightScale),
                      bounds.height() / 2.0f * (1 - kAnimationHeightScale));
  transform.Scale(kAnimationHeightScale, kAnimationHeightScale);
"""
TOAST_SOLID = """  GetDialogClientView()->SetBackground(
      views::CreateSolidBackground(ui::kColorToastBackgroundProminent));
"""
TOAST_PLACE = re.compile(
    r"  // Take bubble out of its original bounds to cross \"line of death\", unless in\n"
    r".*?  const int y = [^;]+;\n",
    re.S,
)
TOAST_BOTTOM = """  const int y = std::max(
      anchor_bounds.bottom(),
      anchor_widget_bounds.bottom() - kSpaceBelowToast -
          preferred_size.height() + views::BubbleBorder::kShadowBlur);
"""

NOTE_TITLE = re.compile(
    r"  // Title insets assume there is content .*?"
    r"      views::DISTANCE_BUBBLE_PREFERRED_WIDTH\)\);\n",
    re.S,
)
NOTE_SIZE = """  set_margins(gfx::Insets::TLBR(18, 18, 18, 44));
  set_fixed_width(kite::kNoteWidth);
  SetShowTitle(false);
"""
NOTE_LABEL = re.compile(
    r"  // Use a normal label's style for the title since there is no content\.\n"
    r".*?  title_label->SetElideBehavior\(gfx::NO_ELIDE\);\n",
    re.S,
)
NOTE_WORDS = """  AddChildView(CreatePageNote(text));
"""
NOTE_ANCHOR = """// The regular PageInfoBubbleView is not supported for internal Chrome pages and
"""
NOTE_CODE = """std::unique_ptr<views::View> CreatePageNote(int text) {
  std::u16string title = l10n_util::GetStringUTF16(text);
  switch (text) {
    case IDS_PAGE_INFO_EXTENSION_PAGE:
      return kite::CreateNote(kKiteExtensionsIcon, title,
                              u"It belongs to an extension you added.");
    case IDS_PAGE_INFO_VIEW_SOURCE_PAGE:
      return kite::CreateNote(kKiteToolsIcon, title,
                              u"This is the code the website is made of.");
    case IDS_PAGE_INFO_DEVTOOLS_PAGE:
      return kite::CreateNote(kKiteToolsIcon, title,
                              u"It shows how a website is built.");
    case IDS_PAGE_INFO_FILE_PAGE:
      return kite::CreateNote(kKiteFileIcon, title,
                              u"Kite opened it from your files, not the web.");
    case IDS_PAGE_INFO_READER_MODE_PAGE_SECURE:
      return kite::CreateNote(
          kKiteSpaceReaderIcon, u"Reader view",
          u"Only the words and pictures. The page came over a secure "
          u"connection.");
    case IDS_PAGE_INFO_READER_MODE_PAGE:
      return kite::CreateNote(
          kKiteSpaceReaderIcon, u"Reader view",
          u"Only the words and pictures. The page came over an insecure "
          u"connection.");
    default:
      return kite::CreateNote(kKiteMarkIcon, title,
                              u"It is built into the browser, not a website.");
  }
}

"""


def shape_bars(src):
    code = src / BARS / "infobar_view.cc"
    if "kMessageCorner" in features.read(code):
        return
    features.replace_once(code, BAR_ICON, BAR_SIZES)
    features.replace_once(code, BAR_SHAPE, BAR_SHAPE + BAR_ROUND)
    features.replace_once(code, BAR_CENTRED, BAR_CENTRED + "  primary_space->SetVisible(false);\n")
    features.replace_once(code, BAR_BALANCED, "  const int right_side_width = 0;\n")
    features.replace_once(code, BAR_WORDS, BAR_WIDE_WORDS)
    features.replace_once(code, BAR_SPACER, BAR_SPACER + "  right_spacer_->SetVisible(false);\n")
    features.replace_once(code, BAR_SHOWN, BAR_SHOWN + BAR_DROPS)
    features.add_include(code, "ui/compositor/layer.h", "ui/compositor/layer_animator.h")
    features.add_include(code, "ui/compositor/layer_animator.h", "ui/gfx/animation/animation.h")
    features.add_include(code, "ui/gfx/color_utils.h", "ui/gfx/geometry/rounded_corners_f.h")
    features.add_include(code, "ui/gfx/geometry/rounded_corners_f.h", "ui/gfx/geometry/transform.h")
    features.add_include(code, "ui/views/accessibility/view_accessibility.h", "ui/views/animation/animation_builder.h")
    features.replace_once(src / BARS / "confirm_infobar.cc", LABEL_FITS, LABEL_FILLS)


def stack_bars(src):
    code = src / BARS / "infobar_container_view.cc"
    if "kMessageSide" in features.read(code):
        return
    features.replace_once(code, STACK_LINE, STACK_SPACE)
    features.replace_once(code, STACK_SHADOW, STACK_SHADOW + "  content_shadow_->SetVisible(false);\n")
    features.replace_once(code, STACK_COLOR, "  SetBackground(views::CreateSolidBackground(kColorToolbar));\n")
    features.replace_once(code, STACK_PLACE, STACK_PLACE_CARDS)
    features.replace_once(code, STACK_SIZE_CAPTURE, STACK_SIZE_CAPTURE.replace("[this]", "[]"))
    features.replace_once(code, STACK_SIZE, STACK_SIZE_CARDS)


def float_toasts(src):
    code = src / TOAST
    text = features.read(code)
    if "kSpaceBelowToast" in text:
        return
    if len(TOAST_PLACE.findall(text)) != 1:
        raise features.FeatureError("toasts are placed differently now; check kite_messages.py")
    if text.count(TOAST_SOLID) != 1:
        raise features.FeatureError("toasts are painted differently now; check kite_messages.py")
    text = TOAST_PLACE.sub(lambda _: TOAST_BOTTOM, text).replace(TOAST_SOLID, "", 1)
    features.write(code, text)
    features.replace_once(code, TOAST_MOVES, TOAST_DROPS)
    features.replace_once(code, TOAST_SCALES, TOAST_SCALES_EVENLY)


def dress_page_note(src):
    code = src / PAGE_NOTE
    text = features.read(code)
    if "CreatePageNote" in text:
        return
    for pattern, change in ((NOTE_TITLE, NOTE_SIZE), (NOTE_LABEL, NOTE_WORDS)):
        if len(pattern.findall(text)) != 1:
            raise features.FeatureError("the card for built-in pages changed; check kite_messages.py")
        text = pattern.sub(lambda _: change, text)
    at = text.rindex("}  // namespace\n", 0, text.index(NOTE_ANCHOR))
    features.write(code, text[:at] + NOTE_CODE + text[at:])
    features.add_include(code, "chrome/browser/page_info/page_info_features.h", "chrome/browser/kite/kite_card.h")
    features.add_include(code, "chrome/browser/kite/kite_card.h", "chrome/app/vector_icons/vector_icons.h")


def apply(src):
    shape_bars(src)
    stack_bars(src)
    float_toasts(src)
    dress_page_note(src)
