import base64
import shutil

import kite_features as features

RESOURCES = "chrome/browser/resources"
ELEMENTS = "ui/webui/resources/cr_elements"
PICKER = "third_party/blink/renderer/core/html/forms/resources"
POPUP = "ui/views/widget/desktop_aura/desktop_native_widget_aura.cc"
MARK = "/* kite */"
OVERRIDES = "/* stylelint-disable no-duplicate-selectors */"
TEXT_STYLE = "chrome://resources/css/text_defaults_md.css"

PAGES = {
    "password_manager/password_manager.html": ("page.css", "passwords-page.css"),
    "history/history.html": ("page.css", "side-page.css"),
    "extensions/extensions.html": ("page.css", "side-page.css"),
    "bookmarks/bookmarks.html": ("page.css",),
    "settings/settings.html": ("page.css", "side-page.css"),
    "certificate_viewer/certificate_viewer.html": ("page.css", "certificate.css"),
}

PRIVATE_PAGE = f"{RESOURCES}/new_tab_page_incognito_guest"
PRIVATE_STYLE = '<link rel="stylesheet" href="incognito_tab.css">\n'
THEME_COLORS = '<link rel="stylesheet" href="chrome://theme/colors.css?sets=ui">\n'

PARTS = {
    f"{PRIVATE_PAGE}/incognito_tab.css": "incognito.css",
    f"{ELEMENTS}/cr_toolbar/cr_toolbar.css": "toolbar.css",
    f"{ELEMENTS}/cr_toolbar/cr_toolbar_search_field.css": "search.css",
    f"{ELEMENTS}/cr_nav_menu_item_style_lit.css": "nav.css",
    f"{ELEMENTS}/cr_page_selector/cr_page_selector.css": "views.css",
    f"{ELEMENTS}/cr_dialog/cr_dialog.css": "dialog.css",
    f"{ELEMENTS}/cr_button/cr_button.css": "button.css",
    f"{ELEMENTS}/cr_toggle/cr_toggle.css": "toggle.css",
    f"{RESOURCES}/password_manager/shared_style_lit.css": "passwords.css",
    f"{RESOURCES}/password_manager/toolbar.css": "password-toolbar.css",
    f"{RESOURCES}/bookmarks/folder_node.css": "folders.css",
    f"{RESOURCES}/extensions/item.css": "item.css",
    f"{RESOURCES}/extensions/toolbar.css": "extensions-row.css",
}

INSPECT = "third_party/devtools-frontend/src/front_end"
INSPECT_COLORS = f"{INSPECT}/design_system_tokens.css"
INSPECT_TABS = f"{INSPECT}/ui/legacy/tabbedPane.css"
INSPECT_FONTS = [
    ("Kite Sans", "plus-jakarta-sans", "200 800"),
    ("Kite Mono", "geist-mono", "100 900"),
]

EXTENSIONS_DRAWER = "#devDrawer[expanded] { border-bottom-color: var(--cr-separator-color); }\n"
EXTENSIONS_LOGO = """picture[slot='product-logo'] img {
  display: block;
  height: 100%;
  width: 100%;
}
"""
PASSWORD_LOGO = f"{RESOURCES}/password_manager/images/password_manager_logo.svg"
LIST_BORDER = "  static LISTBOX_SELECT_BORDER = 1;\n"
KITE_LIST_BORDER = "  static LISTBOX_SELECT_BORDER = 5;\n"
FRAMELESS = "      init_params.remove_standard_frame = true;\n"
ROUND_LIST = "      init_params.rounded_corners = gfx::RoundedCornersF(8);\n"


def keep_theirs(path):
    print(f"::warning title=Kite page style::{path} moved; Chromium's look is kept there")


def style_page(src, styles, name, parts):
    path = src / RESOURCES / name
    if not path.is_file():
        keep_theirs(name)
        return
    text = features.read(path)
    if MARK in text:
        return
    if text.count("</head>") != 1:
        raise features.FeatureError(f"{name} no longer has one head")
    css = "\n".join(features.read(styles / part) for part in parts)
    fonts = "" if TEXT_STYLE in text else f'<link rel="stylesheet" href="{TEXT_STYLE}">\n'
    colors = "" if "chrome://theme/colors.css" in text else THEME_COLORS
    features.write(path, text.replace("</head>", f"{fonts}{colors}<style>{MARK}\n{css}</style>\n</head>"))


def style_part(src, styles, name, part):
    path = src / name
    if not path.is_file():
        keep_theirs(name)
        return
    text = features.read(path)
    if MARK not in text:
        features.write(path, f"{text.rstrip()}\n\n{MARK}\n{OVERRIDES}\n{features.read(styles / part)}")


def inspect_font(kite, family, package, weights):
    path = kite / f"node_modules/@fontsource-variable/{package}/files/{package}-latin-wght-normal.woff2"
    if not path.is_file():
        raise features.FeatureError(f"{path} is missing; run npm ci first")
    data = base64.b64encode(path.read_bytes()).decode("ascii")
    return (
        "@font-face {\n"
        f"  font-family: '{family}';\n"
        f"  font-weight: {weights};\n"
        f"  src: url('data:font/woff2;base64,{data}') format('woff2');\n"
        "}\n\n"
    )


def style_inspect(src, kite, styles):
    style_part(src, styles, INSPECT_TABS, "devtools-tabs.css")
    path = src / INSPECT_COLORS
    if not path.is_file():
        keep_theirs(INSPECT_COLORS)
        return
    text = features.read(path)
    if MARK in text:
        return
    fonts = "".join(inspect_font(kite, *font) for font in INSPECT_FONTS)
    features.write(path, f"{text.rstrip()}\n\n{MARK}\n{fonts}{features.read(styles / 'devtools.css')}")


def style_website_lists(src, styles):
    style_part(src, styles, f"{PICKER}/list_picker.css", "website-list.css")
    features.replace_once(src / PICKER / "list_picker.js", LIST_BORDER, KITE_LIST_BORDER)
    features.replace_once(src / POPUP, FRAMELESS, FRAMELESS + ROUND_LIST)
    features.add_include(src / POPUP, "ui/gfx/geometry/rect.h", "ui/gfx/geometry/rounded_corners_f.h")


PROFILE_PAGE = f"{RESOURCES}/settings/people_page/people_page.html.ts"
GOOGLE_ROW = '<cr-link-row id="sync-setup" label='
NO_GOOGLE_ROW = '<cr-link-row id="sync-setup" hidden label='
GOOGLE_ROWS = [
    [PROFILE_PAGE, GOOGLE_ROW, NO_GOOGLE_ROW],
    [PROFILE_PAGE, '        ?hidden="${this.shouldHideSyncSetupLinkRow_()}">', '        data-kite="sync">'],
    [PROFILE_PAGE, '<cr-link-row id="google-services" label=', '<cr-link-row id="google-services" hidden label='],
    [PROFILE_PAGE, '        ?hidden="${!this.shouldHideSyncSetupLinkRow_()}">', '        data-kite="services">'],
]
SHARED_ICONS = "ui/webui/resources/cr_elements/icons.html.ts"
FIRST_LOGO = '      <g id="chrome-product">\n'
SECOND_LOGO = '      <g id="chrome-product" viewBox="0 -960 960 960">\n'


def kite_marks(kite):
    svg = features.read(kite / "assets/icons/kite.svg")
    drawing = svg[svg.index(">") + 1 : svg.rindex("</svg>")].strip()
    style = 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"'
    mark = f'      <g id="chrome-product" viewBox="0 0 24 24" {style}>{drawing}</g>\n'
    return [
        [SHARED_ICONS, FIRST_LOGO, mark + '      <g id="first-product">\n'],
        [SHARED_ICONS, SECOND_LOGO, mark + '      <g id="second-product" viewBox="0 -960 960 960">\n'],
    ]


OLD_SKY = "    --kite-sky: var(--color-sys-tonal-container, #3a3470);\n    --kite-halo: #f3a6c838;\n"


def sky_lines(kite):
    css = features.read(kite / "engine/kite/pages/page.css")
    start = css.index("    --kite-sky: rgb(from ")
    return css[start : css.index("    --kite-surface:", start)]


def small_fix(kite):
    colors = [[f"{RESOURCES}/{name}", f"<style>{MARK}\n", f"{THEME_COLORS}<style>{MARK}\n"] for name in PAGES]
    toolbar = f"{RESOURCES}/extensions/toolbar.css"
    row = features.read(kite / "engine/kite/pages/extensions-row.css")
    drawer, end, gap = row.partition(EXTENSIONS_DRAWER)
    skies = [[f"{RESOURCES}/{name}", OLD_SKY, sky_lines(kite)] for name in PAGES]
    return colors + skies + [
        *GOOGLE_ROWS,
        *kite_marks(kite),
        [toolbar, EXTENSIONS_LOGO, f"{EXTENSIONS_LOGO}\n{MARK}\n{OVERRIDES}\n{drawer}{end}"],
        [toolbar, end, end + gap],
    ]


def apply(src, kite):
    styles = kite / "engine/kite/pages"
    for name, parts in PAGES.items():
        style_page(src, styles, name, parts)
    for name, part in PARTS.items():
        style_part(src, styles, name, part)
    features.replace_once(src / PRIVATE_PAGE / "incognito_tab.html", PRIVATE_STYLE, THEME_COLORS + PRIVATE_STYLE)
    logo = src / PASSWORD_LOGO
    if logo.is_file():
        shutil.copyfile(styles / "password-logo.svg", logo)
    else:
        keep_theirs(PASSWORD_LOGO)
    for page, before, after in GOOGLE_ROWS + kite_marks(kite):
        features.replace_once(src / page, before, after)
    style_inspect(src, kite, styles)
    style_website_lists(src, styles)
