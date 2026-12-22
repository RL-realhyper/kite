import kite_features as features
import kite_version_page

LOADER = "content/browser/webui/web_ui_url_loader_factory.cc"
LOADER_FOLDER = "content/browser/webui"
STYLES = "ui/webui/resources/css"
ADDRESSES = "components/webui/chrome_urls/resources"
RESOURCES = "chrome/browser/resources"
MARK = "/* kite */"
OVERRIDES = "/* stylelint-disable no-duplicate-selectors */"

INCLUDE = '#include "content/browser/webui/network_error_url_loader.h"\n'
LOOK_INCLUDE = '#include "content/browser/webui/kite_page_look.h"\n'
SEND = """  // Send the bytes to the client. Failed requests do not count towards load
  // time metrics.
"""
ADD_LOOK = """  if (headers->mime_type == "text/html") {
    const std::string page = data_source->source()->GetSource();
    if (!kite::HasItsOwnLook(page)) {
      bytes = base::MakeRefCounted<base::RefCountedString>(
          kite::AddPageLook(page, base::as_string_view(*bytes)));
    }
  }

"""

FIRST_STYLE = '    "action_link.css",\n'
KITE_STYLE = '    "action_link.css",\n    "kite_pages.css",\n'

STYLE_FILES = {
    f"{ADDRESSES}/app.css": ("addresses.css",),
    f"{RESOURCES}/about_sys/app.css": ("system.css",),
    f"{RESOURCES}/key_value_pair_viewer_shared/key_value_pair_viewer.css": ("reports.css", "system.css"),
    f"{RESOURCES}/usb_internals/usb_internals.css": ("reports.css",),
}
PAGE_FILES = {
    f"{RESOURCES}/engagement/app.html": ("reports.css",),
    "components/enterprise/connectors/resources/connectors_tabs.html": ("reports.css", "connectors.css"),
    "components/metrics/debug/app.html": ("reports.css",),
    "content/browser/resources/gpu/info_view.html": ("reports.css",),
}
TEMPLATE_FILES = (
    f"{RESOURCES}/app_service_internals/app_service_internals.html.ts",
    f"{RESOURCES}/on_device_translation_internals/app.html.ts",
    f"{RESOURCES}/web_app_internals/app.html.ts",
)
TEMPLATE = "  return html`"

LIST_CHANGES = (
    ("app.ts", "  private onHashChanged_(", "  protected inKite_(url: string): string {\n    return url.replace('chrome://', 'kite://');\n  }\n\n  private onHashChanged_("),
    ("app.html.ts", "<h2>List of Chrome URLs</h2>", "<h2>Kite pages</h2>"),
    ("app.html.ts", '<a href="#">chrome://chrome-urls</a>', '<a href="#">kite://chrome-urls</a>'),
    ("app.html.ts", "Internal Debugging Page URLs</h2>", "Pages for developers</h2>"),
    ("app.html.ts", "<span>Internal debugging pages are currently </span>", "<span>Pages for developers are currently </span>"),
    ("app.html.ts", "<h2>Command URLs for Debug</h2>", "<h2>Test commands</h2>"),
    ("app.html.ts", "The following URLs are for debugging purposes only.", "These addresses are only for testing."),
    ("app.html.ts", "html`<li>${url}</li>`", "html`<li>${this.inKite_(url)}</li>`"),
    ("app.ts", "'Disable internal debugging pages'", "'Turn off pages for developers'"),
    ("app.ts", "'Enable internal debugging pages'", "'Turn on pages for developers'"),
    ("chrome_urls.html", "<title>Chrome URLs</title>", "<title>Kite pages</title>"),
)


def existing(src, name):
    path = src / name
    if path.is_file():
        return path
    print(f"::warning title=Kite page style::{name} moved; Chromium's look is kept there")
    return None


def show_kite_addresses(src):
    page = src / ADDRESSES / "app.html.ts"
    text = features.read(page)
    for old in ('">${info.url}</a>', "html`<li>${info.url}</li>`"):
        if old not in text and "this.inKite_(info.url)" not in text:
            raise features.FeatureError(f"the list of built-in pages no longer has {old}")
        text = text.replace(old, old.replace("info.url", "this.inKite_(info.url)"))
    features.write(page, text)
    for name, old, new in LIST_CHANGES:
        features.replace_once(src / ADDRESSES / name, old, new)


def style_components(src, styles):
    def look(parts):
        return "\n".join(features.read(styles / part) for part in parts)

    for name, parts in STYLE_FILES.items():
        path = existing(src, name)
        if path and MARK not in features.read(path):
            features.write(path, f"{features.read(path).rstrip()}\n\n{MARK}\n{OVERRIDES}\n{look(parts)}")
    for name, parts in PAGE_FILES.items():
        path = existing(src, name)
        text = features.read(path) if path else MARK
        if MARK not in text:
            before, after = text.split("</style>", 1)
            features.write(path, f"{before}\n{MARK}\n{look(parts)}</style>{after}")
    for name in TEMPLATE_FILES:
        path = existing(src, name)
        text = features.read(path) if path else MARK
        if MARK not in text:
            before, after = text.split(TEMPLATE, 1)
            features.write(path, f"{before}{TEMPLATE}<style>\n{MARK}\n{look(('reports.css',))}</style>{after}")


def write_shared_style(src, styles, fonts):
    parts = ("page.css", "internals.css", "reports.css")
    look = "\n".join(features.read(styles / part) for part in parts)
    features.write(src / STYLES / "kite_pages.css", f"{OVERRIDES}\n\n{fonts}\n{look}")
    features.replace_once(src / STYLES / "BUILD.gn", FIRST_STYLE, KITE_STYLE)


def add_look_to_pages(src, kite):
    header = src / LOADER_FOLDER / "kite_page_look.h"
    features.write(header, features.read(kite / "engine/kite/native/page_look.h"))
    features.replace_once(src / LOADER, INCLUDE, LOOK_INCLUDE + INCLUDE)
    features.replace_once(src / LOADER, SEND, ADD_LOOK + SEND)


def apply(src, kite, fonts):
    styles = kite / "engine/kite/pages"
    write_shared_style(src, styles, fonts)
    add_look_to_pages(src, kite)
    style_components(src, styles)
    show_kite_addresses(src)
    kite_version_page.apply(src, kite)
