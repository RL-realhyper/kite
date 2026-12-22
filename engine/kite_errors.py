import base64

import kite_features as features

STYLE = "components/neterror/resources/neterror.css"
PAGE = "components/neterror/resources/neterror.ts"
FACTS = "components/error_page/common/localized_error.cc"

FONTS = [
    ("Plus Jakarta Sans", "200 800", "@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2"),
    ("Instrument Serif", "400", "@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2"),
]

KITE_LOOK = """
body {
  --background-color: transparent;
  --error-code-color: #44557d;
  --heading-color: #0e1a33;
  --kite-card: #ffffffb8;
  --kite-line: #2f6bff24;
  --link-color: #1f56e0;
  --primary-button-fill-color: #2f6bff;
  --primary-button-fill-color-active: #1f56e0;
  --primary-button-text-color: #fff;
  --secondary-button-border-color: #2f6bff33;
  --secondary-button-fill-color: #ffffffb8;
  --secondary-button-hover-border-color: #2f6bff66;
  --secondary-button-hover-fill-color: #fff;
  --secondary-button-text-color: #1f56e0;
  --small-link-color: #1f56e0;
  --text-color: #34456b;
}

body.neterror {
  background: linear-gradient(180deg, #bfddff, #eaf3ff 60%, #fbfdff) fixed;
  color: var(--text-color);
  font-family: 'Plus Jakarta Sans', system-ui, sans-serif !important;
}

#main-message h1 {
  font-family: 'Instrument Serif', Georgia, serif;
  font-size: 2.3em;
  line-height: 1.08;
}

#main-message h1 span {
  font-weight: 400;
}

#suggestions-list a,
.link-button {
  color: var(--link-color);
  text-transform: none;
}

.neterror button {
  border-radius: 999px;
  font-family: inherit;
  font-weight: 600;
  padding: 11px 20px;
  white-space: nowrap;
}

.neterror button:focus-visible,
.neterror a:focus-visible {
  outline: 2px solid var(--link-color);
  outline-offset: 2px;
}

.icon.icon-generic {
  animation: hang 5s ease-in-out infinite;
  content: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='72' height='116' viewBox='14 4 36 58'%3E%3Cpath d='M31.2 5.6 17 19 31.2 42.2z' fill='%236FB1FF'/%3E%3Cpath d='M32.8 5.6 47 19 32.8 42.2z' fill='%232F6BFF'/%3E%3Cpath d='M32 43c1.2 5-5.2 5.6-3.6 10.2 1.2 3.4 5.6 3.4 5.6 7.8' fill='none' stroke='%236FB1FF' stroke-width='1.75' stroke-linecap='round'/%3E%3Cpath d='M26.4 49.2l3.2 1.6-3.2 1.6zM32.8 49.2l-3.2 1.6 3.2 1.6z' fill='%23FFD98A'/%3E%3C/svg%3E");
  filter: none;
  height: 116px;
  transform: rotate(24deg);
  transform-origin: 50% 35%;
  width: 72px;
}

#older-copies {
  background: var(--kite-card);
  border: 1px solid var(--kite-line);
  border-radius: 24px;
  margin-top: 26px;
  padding: 18px 20px 20px;
}

#older-copies h2 {
  color: var(--heading-color);
  font-size: 1em;
  font-weight: 700;
  margin: 0 0 4px;
}

#older-copies p {
  font-size: .87em;
  line-height: 1.55;
  margin: 0 0 14px;
}

#older-copies a {
  border-radius: 999px;
  color: var(--link-color);
  display: inline-block;
  font-size: .87em;
  font-weight: 600;
  padding: 9px 16px;
}

#older-copies a:first-of-type {
  background: var(--primary-button-fill-color);
  color: var(--primary-button-text-color);
  margin-inline-end: 6px;
}

#older-copies a:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

@keyframes hang {
  50% { transform: rotate(14deg) translateY(10px); }
}

@keyframes settle {
  from { opacity: 0; transform: translateY(14px); }
}

@media (min-width: 721px) and (min-height: 480px) {
  html:not(.offline):not([subframe]) .interstitial-wrapper {
    margin: 0 auto;
    max-width: 780px;
    padding: 13vh 24px 48px;
  }

  html:not(.offline):not([subframe]) #main-content {
    column-gap: 56px;
    display: grid;
    grid-template-columns: 130px minmax(0, 1fr);
  }

  html:not(.offline):not([subframe]) #main-content > .icon {
    justify-self: center;
    margin: 8px 0 0;
  }

  html:not(.offline):not([subframe]) .icon.icon-generic {
    height: 180px;
    width: 112px;
  }

  html:not(.offline):not([subframe]) #buttons,
  html:not(.offline):not([subframe]) #details {
    margin-inline-start: 186px;
  }

  html:not(.offline):not([subframe]) #buttons {
    margin-top: 28px;
  }

  html:not(.offline):not([subframe]) #control-buttons,
  html:not(.offline):not([subframe]) #details-button {
    float: none;
  }

  html:not(.offline):not([subframe]) #buttons {
    display: flex;
    gap: 10px;
  }

  html:not(.offline):not([subframe]) #buttons::after {
    content: none;
  }
}

@media (max-width: 720px), (max-height: 479px) {
  html:not(.offline) body.neterror .interstitial-wrapper {
    padding-top: 9vh;
  }

  html:not(.offline) body.neterror #main-content {
    margin: 0;
    padding-bottom: 0;
  }

  html:not(.offline) body.neterror .icon {
    margin-bottom: 24px;
  }

  html:not(.offline) body.neterror .nav-wrapper {
    margin: 24px 0;
    padding: 0;
    position: static;
    width: auto;
  }
}

@media (prefers-reduced-motion: no-preference) {
  #older-copies {
    animation: settle 420ms cubic-bezier(0.2, 0.9, 0.2, 1) both;
  }
}

@media (prefers-reduced-motion: reduce) {
  .icon.icon-generic { animation: none; }
}

@media (prefers-color-scheme: dark) {
  body {
    --error-code-color: #aab6d9;
    --heading-color: #f5f7ff;
    --kite-card: #ffffff0f;
    --kite-line: #ffffff1f;
    --link-color: #8cc4ff;
    --primary-button-fill-color: #6fb1ff;
    --primary-button-fill-color-active: #8cc4ff;
    --primary-button-text-color: #070b1c;
    --secondary-button-border-color: #ffffff24;
    --secondary-button-fill-color: #ffffff12;
    --secondary-button-hover-border-color: #ffffff40;
    --secondary-button-hover-fill-color: #ffffff1f;
    --secondary-button-text-color: #f5f7ff;
    --small-link-color: #8cc4ff;
    --text-color: #c9d3f0;
  }

  body.neterror {
    background: linear-gradient(180deg, #070b1c, #141b3d) fixed;
  }
}
"""

CODE_SET = """  result.strings.Set("errorCode", error_code_string);
"""
ADDRESS_SET = """  if (!is_post && failed_url.SchemeIsHTTPOrHTTPS()) {
    result.strings.Set("failedAddress", failed_url.spec());
  }
"""

CODE_FIELD = "  errorCode: string;\n  heading: {\n"
ADDRESS_FIELD = "  errorCode: string;\n  failedAddress?: string;\n  heading: {\n"

HTML_START = "function getHtml(data: TemplateData, showingDetails: boolean) {\n"
OLDER_COPIES = r"""const SAVED_PAGES = 'https://web.archive.org/web/';
const MISSING_SITE_CODES =
    /^(DNS_PROBE_(?!FINISHED_NO_INTERNET)|ERR_NAME_|ERR_ADDRESS_|ERR_CONNECTION_|ERR_TIMED_OUT|ERR_EMPTY_RESPONSE|HTTP ERROR (404|410|5\d\d)$)/;
const HOME_NETWORK_HOSTS =
    /^(\[|\d+(\.\d+){3}$|[^.]+$)|\.(corp|home|internal|lan|local|localhost|onion|test)\.?$/;

function getArchivableAddress(data: TemplateData): string {
  if (isSubFrame || !data.failedAddress ||
      !MISSING_SITE_CODES.test(data.errorCode)) {
    return '';
  }
  const address = new URL(data.failedAddress);
  if (HOME_NETWORK_HOSTS.test(address.hostname)) {
    return '';
  }
  address.username = '';
  address.password = '';
  address.hash = '';
  return address.href;
}

function getOlderCopiesHtml(data: TemplateData) {
  const address = getArchivableAddress(data);
  // clang-format off
  return address ? html`
    <div id="older-copies">
      <h2>Look for an older version</h2>
      <p>The Wayback Machine keeps copies of many websites. It only gets this address if you choose one of these.</p>
      <a href="${SAVED_PAGES + address}" rel="noreferrer">Open the last saved copy</a>
      <a href="${SAVED_PAGES + '*/' + address}" rel="noreferrer">See all saved versions</a>
    </div>
  ` : '';
  // clang-format on
}

"""

CODE_SHOWN = """          <div class="error-code">${data.errorCode}</div>
"""
COPIES_SHOWN = CODE_SHOWN + """
          ${getOlderCopiesHtml(data)}
"""


def font_faces(kite):
    faces = []
    for family, weight, name in FONTS:
        path = kite / "node_modules" / name
        if not path.is_file():
            raise features.FeatureError(f"{path} is missing; run npm ci first")
        data = base64.b64encode(path.read_bytes()).decode()
        faces.append(
            "@font-face {\n"
            f"  font-family: '{family}';\n"
            f"  font-weight: {weight};\n"
            f"  src: url(data:font/woff2;base64,{data}) format('woff2');\n"
            "}\n"
        )
    return "\n".join(faces)


def restyle(src, kite):
    path = src / STYLE
    content = features.read(path)
    if KITE_LOOK not in content:
        features.write(path, content.rstrip("\n") + "\n\n" + font_faces(kite) + KITE_LOOK)


def offer_older_copies(src):
    features.replace_once(src / FACTS, CODE_SET, CODE_SET + ADDRESS_SET)
    page = src / PAGE
    features.replace_once(page, CODE_FIELD, ADDRESS_FIELD)
    features.replace_once(page, HTML_START, OLDER_COPIES + HTML_START)
    features.replace_once(page, CODE_SHOWN, COPIES_SHOWN)


def apply(src, kite):
    restyle(src, kite)
    offer_older_copies(src)
