<p align="center"><img src="assets/art/banner.png" width="100%" alt="The Kite banner: a blue and pink kite with a ribboned tail flying in a soft blue-to-pink sky"></p>

<h1 align="center">Kite</h1>

<p align="center">
  A private browser that’s nice to look at. For Linux, Windows, macOS and Android.<br>
  <a href="https://getkite.pages.dev">Website</a> ·
  <a href="https://getkite.pages.dev/demo/">A first look</a> ·
  <a href="https://getkite.pages.dev/status/">What works today</a> ·
  <a href="https://getkite.pages.dev/changelog/">Changelog</a> ·
  <a href="https://x.com/vanekite">X</a>
</p>

You can already make a browser private. It takes an evening, six extensions and a forum thread from 2019. Kite is our attempt at skipping that evening: ads and trackers are blocked when you open it, nothing asks you to sign up, and the new tab has a sky that follows the time of day.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/window-night.webp">
  <img src="assets/readme/window-day.webp" alt="Kite’s window: tabs, the address bar and a new tab page with a greeting, a search box, shortcuts and a kite flying in the sky">
</picture>

> [!NOTE]
> Kite 1.0.0 is the first release. [Get it here](https://getkite.pages.dev/download/) for Windows, macOS, Linux and Android. [This list](https://getkite.pages.dev/status/) says what has been checked and what hasn’t.

## What it does

**It blocks ads and trackers itself.** The blocker sits in the browser’s network code and isn’t an extension, so it doesn’t depend on what extensions are allowed to do. It uses about 113,000 rules from EasyList and EasyPrivacy, hides the empty boxes that blocked ads leave behind, and has its own code for ads in YouTube videos.

**It makes you harder to recognise.** Canvas, WebGL and audio readings come out slightly different for each site and each session. Tracking codes such as `utm_source` and `fbclid` are cut out of links.

**It keeps quiet.** No telemetry, no crash reports, no “anonymous usage statistics”. Chromium’s connections to Google’s services are removed, thanks to [ungoogled-chromium](https://github.com/ungoogled-software/ungoogled-chromium).

**It works with your own Mullvad account.** The VPN covers everything Kite loads, with a kill switch. You pay Mullvad directly, and Kite never sees your payment.

**It syncs without an account.** Two devices pair with a 12-word code and talk to each other directly. Everything is encrypted before it leaves a device, and there’s no server of ours in between.

**It’s yours to rearrange.** Skies, themes, accent colours, a true black mode for OLED screens, tabs on top or at the side, text sizes, and how much of it moves.

### And the rest

**Tabs**
- Workspaces keep separate sets of tabs, each with its own name, colour and icon.
- Container tabs have their own cookies, so you can use two accounts on one site.
- Tabs you open from the same page gather in a group. Tabs you haven’t used in a while go to sleep.
- Kite opens with the tabs you had, also after a crash.

**On a page**
- Right-click any part of a page to hide it on that site for good, or until you want it back.
- Take a screenshot of an area or the whole page, then copy the picture, copy its text or save it.
- Keep notes beside the page, encrypted on your device.
- When a site is gone, the error page can look for older copies on the Wayback Machine.
- Pages can be translated on your own device, in 57 languages.

**Your things**
- Bring bookmarks, history and search engines from Chrome, Edge, Brave, Vivaldi, Opera or Chromium. Firefox and bookmark files work too.
- Profiles keep work, home and other people apart.
- Saved passwords are encrypted with AES-256, and you can lock them with a password of your own.
- Extensions install from the Chrome Web Store. Older Manifest V2 extensions work from a file.
- Downloads show their speed and time left, and can be paused.
- Kite’s language, the languages you read and your spelling words are in one place in Settings, and all your settings can be saved to a file.

### On Android

The Android app has the same blocker, a home page with the live sky, the address bar at the bottom, workspaces, container tabs, page translation, a screenshot tool, password saving, its own updates, Kite’s own settings, sync, the VPN and hiding parts of a page. Tablets get their tabs in a sidebar. Bookmarks come over with a bookmark file, because Android doesn’t let one app read another’s data. It doesn’t have extensions or profiles. It hasn’t run on a real phone yet.

### What still needs work

The VPN, sync and YouTube blocking are written but haven’t been tested in a finished build yet. In our last test on Linux, links that open in a new tab left their container; the fix is in the next build. Translating a page worked, but the language files aren’t online yet, so you can’t use it before they are. [What works today](https://getkite.pages.dev/status/) has the full list for each system.

### What it connects to

Kite is written to contact only two places by itself:

- **Our website**, once a day up to Kite 1.0.1 and every hour from 1.0.2, to see if there’s a new version. New versions come from GitHub. You can turn this off.
- **Your search engine**, for suggestions while you type in the address bar. No cookies are sent, private windows never ask, and one switch turns it off.

Everything else starts with something you do: Mullvad when you sign in to the VPN, Google’s store when you use its extensions, Mullvad’s or Quad9’s encrypted DNS when you pick one, Unsplash when you choose daily photos, the Wayback Machine when you ask for an older copy, and GitHub for the files of a language you translate. We haven’t measured this in a finished build yet.

### What it doesn’t do

- The VPN covers Kite only, not your other apps.
- No browser can make you impossible to fingerprint. Kite makes it harder.
- Kite is not Tor. If your safety depends on being anonymous, use [Tor Browser](https://www.torproject.org/).
- The Windows installers aren’t signed yet and the Mac apps aren’t approved by Apple, because those certificates cost money every year and Kite is free. We publish signed checksums and build attestations, so you can [check every file](https://getkite.pages.dev/docs/verify/). Our [code signing policy](https://getkite.pages.dev/docs/signing/) has the details.

## How it’s put together

Kite doesn’t keep a copy of Chromium. Building it takes Chromium’s source, puts the ungoogled-chromium patches on top, and then runs the scripts in `engine/`, which add Kite’s own code. Each script looks for the exact lines it expects and stops if Chromium has changed them, so an update can’t quietly break something.

```mermaid
flowchart LR
  A[Chromium] --> B[ungoogled-chromium patches] --> C[Kite’s engine scripts] --> E[Kite]
  D[Kite’s pages] --> C
  F[VPN, sync and update helpers] --> C
```

| Folder | What’s in it |
|---|---|
| [`engine/`](engine) | Everything that turns Chromium into Kite: the C++ and Android code, the scripts that add it, the blocker’s rules, the translator and the packaging for each system |
| [`chromium-ui/`](chromium-ui) | Kite’s own pages: new tab, settings, welcome, What’s new, downloads, Shield, VPN, sync, workspaces (TypeScript and Lit) |
| [`vpn-helper/`](vpn-helper) | Mullvad sign-in, the WireGuard tunnel and the local proxy (Go) |
| [`sync-helper/`](sync-helper) | The 12-word code, encryption, merging and device-to-device transfer (Go) |
| [`update-helper/`](update-helper) | Checks that a new version is really ours, then installs it (Go) |
| [`website/`](website) | [getkite.pages.dev](https://getkite.pages.dev) (Astro) |
| [`tokens/`](tokens) | Colours, type, spacing and motion, shared by the browser and the website |
| [`motion/`](motion) | The live sky |
| [`i18n/`](i18n) | Translations |
| [`tools/`](tools), [`tests/`](tests) | Build scripts, checks and tests |
| [`assets/`](assets), [`packaging/`](packaging) | Icons, artwork and installers |

## Running it

You need [Node.js](https://nodejs.org) 22 or newer. The pages and the website run without building a browser:

```sh
npm install
npm run ui:dev      # Kite’s pages at http://localhost:5173
npm run site:dev    # the website at http://localhost:4321
npm run prototype   # builds the whole Kite window as web pages in prototype/
npm test
```

The three helpers need [Go](https://go.dev):

```sh
npm run helpers:build
```

### Building the whole browser

This is the slow part. Chromium is one of the largest programs there is: plan for at least 100 GB of free disk space and many hours. The workflows in [`.github/workflows`](.github/workflows) do it on GitHub’s free machines by splitting a build into parts of up to six hours, which takes one to three days. If you fork Kite, the same workflows run in your fork. [More about building](https://getkite.pages.dev/docs/build/).

## Helping out

- **Found a bug, or a sentence that sounds wrong in your language?** [Open an issue](https://github.com/RL-realhyper/kite/issues). Most translations were made by a program, so corrections from people who speak the language help a lot.
- **Found a security problem?** Please don’t post it publicly. [Report it privately](https://github.com/RL-realhyper/kite/security/advisories/new) instead; [SECURITY.md](SECURITY.md) explains how.
- **Want to change code?** Open an issue first if it’s more than a small fix, so nobody works on the same thing twice. Run `npm test` before you send it.

## Thanks

To the people behind [Chromium](https://www.chromium.org) and [ungoogled-chromium](https://github.com/ungoogled-software/ungoogled-chromium), who did the hard part. To the volunteers who keep [EasyList and EasyPrivacy](https://easylist.to) up to date. And to everyone whose work is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Licence

Kite is made by Vane Labs and published under the [Mozilla Public License 2.0](LICENSE): use it, read it, change it. If you change these files and share the result, share your changes too.

Works with Mullvad VPN. Kite is not affiliated with or endorsed by Mullvad VPN AB.
