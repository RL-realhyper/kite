import kite_features as features

CARD = "chrome/browser/kite/kite_card.h"
PAGE_INFO = "components/page_info/page_info.cc"
PROTOCOL = "chrome/browser/ui/views/external_protocol_dialog"
INSTALL = "chrome/browser/ui/views/web_apps"
DIY_PAGE = f"{INSTALL}/web_app_diy_install_dialog.cc"

ADS_ROW = """  if (info.type == ContentSettingsType::ADS) {
    if (!base::FeatureList::IsEnabled(
            subresource_filter::kSafeBrowsingSubresourceFilter)) {
      return false;
    }

    return delegate_->IsSubresourceFilterActivated(site_url_);
  }
"""
NO_ADS_ROW = """  if (info.type == ContentSettingsType::ADS) {
    return false;
  }
"""

PROTOCOL_MESSAGE = """  message_box_view_ = AddChildView(std::make_unique<views::MessageBoxView>(
      GetMessageTextForOrigin(initiating_origin_)));

  ChromeLayoutProvider* provider = ChromeLayoutProvider::Get();
  gfx::Insets dialog_insets = provider->GetDialogInsetsForContentType(
      views::DialogContentType::kText, views::DialogContentType::kText);
  dialog_insets.set_left(0);
  set_margins(dialog_insets);
"""
PROTOCOL_CARD = """  SetShowTitle(false);
  set_fixed_width(kite::kCardWidth);
  set_margins(gfx::Insets(24));
  views::View* card = AddChildView(kite::CreateCard());
  card->AddChildView(kite::CreateCardTop(
      kKiteOpenOutsideIcon, ExternalProtocolDialog::GetWindowTitle(),
      GetMessageTextForOrigin(initiating_origin_)));
"""
PROTOCOL_CHOICE = "    message_box_view_->SetCheckBoxLabel(l10n_util::GetStringFUTF16(\n"
PROTOCOL_SWITCH = """    remember_ = kite::AddCardOption(
        card,
        l10n_util::GetStringFUTF16(
"""
PROTOCOL_MEMBER = """  // The message box whose commands we handle.
  raw_ptr<views::MessageBoxView> message_box_view_ = nullptr;
"""

MODAL = """  auto dialog = views::BubbleDialogModelHost::CreateModal(
"""
DIY_TITLE = "      .SetTitle(l10n_util::GetStringUTF16(IDS_DIY_APP_INSTALL_DIALOG_TITLE))\n"
DIY_WORDS = """      .SetTitle(l10n_util::GetStringUTF16(IDS_DIY_APP_INSTALL_DIALOG_TITLE))
      .SetSubtitle(
          l10n_util::GetStringUTF16(IDS_DIY_APP_INSTALL_DIALOG_SUBTITLE))
"""
DIY_FIELD = """  // Set the `text_field` as the focusable view of the dialog.
  dialog_model_builder
"""
DIY_TOP = """  dialog_model_builder.AddCustomField(
      std::make_unique<views::BubbleDialogModelHost::CustomView>(
          kite::CreateInstallTop(start_url),
          views::BubbleDialogModelHost::FieldType::kText));

"""


def leave_ads_to_shield(src):
    features.replace_once(src / PAGE_INFO, ADS_ROW, NO_ADS_ROW)


def dress_open_outside(src):
    header = src / f"{PROTOCOL}.h"
    code = src / f"{PROTOCOL}.cc"
    features.replace_once(header, PROTOCOL_MEMBER, "  raw_ptr<views::ToggleButton> remember_ = nullptr;\n")
    features.replace_once(header, "class MessageBoxView;\n", "class ToggleButton;\n")
    features.add_include(code, "chrome/browser/ui/views/external_protocol_dialog.h", CARD)
    features.add_include(code, CARD, "chrome/app/vector_icons/vector_icons.h")
    features.add_include(code, "chrome/app/vector_icons/vector_icons.h", "ui/views/controls/button/toggle_button.h")
    features.replace_once(code, PROTOCOL_MESSAGE, PROTOCOL_CARD)
    features.replace_once(code, PROTOCOL_CHOICE, PROTOCOL_SWITCH)
    features.replace_once(
        code,
        "  const bool remember = message_box_view_->IsCheckBoxSelected();\n",
        "  const bool remember = remember_ && remember_->GetIsOn();\n",
    )
    features.replace_once(code, "  message_box_view_->SetCheckBoxSelected(checked);\n", "  remember_->SetIsOn(checked);\n")


def dress_install(src):
    for name, title in (("simple", "app_name.value()"), ("detailed", "title.value()")):
        path = src / INSTALL / f"web_app_{name}_install_dialog.cc"
        add_first_include(path)
        text = features.read(path)
        if "kite::CreateInstallTop(" in text:
            continue
        at = text.index("WebAppIconNameAndOriginView::Create(\n")
        end = text.index("dialog_image_info.is_maskable)", at) + len("dialog_image_info.is_maskable)")
        text = text[:at] + f"kite::CreateInstallTop(icon_image, {title}, start_url)" + text[end:]
        features.write(path, text)
        enlarge_picture(path)
        hide_title(path, name == "simple")
    page = src / DIY_PAGE
    add_first_include(page)
    features.replace_once(page, DIY_WORDS, DIY_TITLE)
    features.replace_once(page, DIY_FIELD, DIY_TOP + DIY_FIELD)
    hide_title(page)


def add_first_include(path):
    text = features.read(path)
    if f'#include "{CARD}"\n' in text:
        return
    at = text.index('#include "chrome/browser/')
    features.write(path, text[:at] + f'#include "{CARD}"\n' + text[at:])


def enlarge_picture(path):
    text = features.read(path)
    if "kite::kCardPicture" in text:
        return
    if "gfx::Size(kIconSize, kIconSize)" not in text:
        raise features.FeatureError(f"the install window's picture changed in {path}")
    features.write(path, text.replace("kIconSize", "kite::kCardPicture"))


def hide_title(path, narrow=True):
    text = features.read(path)
    if "dialog->SetShowTitle(false);" in text:
        return
    width = "  dialog->set_fixed_width(kite::kCardWidth);\n"
    at = text.index(MODAL)
    end = text.index("ui::mojom::ModalType::kChild);\n", at) + len("ui::mojom::ModalType::kChild);\n")
    features.write(path, text[:end] + "  dialog->SetShowTitle(false);\n" + (width if narrow else "") + text[end:])


def apply(src):
    leave_ads_to_shield(src)
    dress_open_outside(src)
    dress_install(src)
