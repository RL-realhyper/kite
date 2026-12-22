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
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/new-tab-night.png">
  <img src="assets/readme/new-tab-day.png" alt="Kite’s new tab page: a greeting, a search box, three shortcuts and a kite flying in the sky">
</picture>

> [!IMPORTANT]
> Kite isn’t finished, and there’s nothing to download yet. Test builds for all four systems are compiling on GitHub’s free machines right now. [This list](https://getkite.pages.dev/status/) says what has been checked and what hasn’t.

## What it does

**It blocks ads and trackers itself.** The blocker sits in the browser’s network code and isn’t an extension, so it doesn’t depend on what extensions are allowed to do. It uses about 113,000 rules from EasyList and EasyPrivacy, hides the empty boxes that blocked ads leave behind, and has its own code for ads in YouTube videos.

**It makes you harder to recognise.** Canvas, WebGL and audio readings come out slightly different for each site and each session. Tracking codes such as `utm_source` and `fbclid` are cut out of links.

**It keeps quiet.** No telemetry, no crash reports, no “anonymous usage statistics”. Chromium’s connections to Google’s services are removed, thanks to [ungoogled-chromium](https://github.com/ungoogled-software/ungoogled-chromium).

**It works with your own Mullvad account.** The VPN covers everything Kite loads, with a kill switch. You pay Mullvad directly, and Kite never sees your payment.

**It syncs without an account.** Two devices pair with a 12-word code and talk to each other directly. Everything is encrypted before it leaves a device, and there’s no server of ours in between.

**It’s yours to rearrange.** Skies, themes, accent colours, workspaces, text sizes, and how much of it moves.

The VPN, sync and YouTube blocking are written but haven’t been tested in a finished build yet.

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
  F[VPN and sync helpers] --> C
```

| Folder | What’s in it |
|---|---|
| [`engine/`](engine) | Everything that turns Chromium into Kite: the C++ code, the scripts that add it, the blocker’s rules and the packaging for each system |
| [`chromium-ui/`](chromium-ui) | Kite’s own pages: new tab, settings, welcome, Shield, VPN, sync, workspaces (TypeScript and Lit) |
| [`vpn-helper/`](vpn-helper) | Mullvad sign-in, the WireGuard tunnel and the local proxy (Go) |
| [`sync-helper/`](sync-helper) | The 12-word code, encryption, merging and device-to-device transfer (Go) |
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
npm test
```

The two helpers need [Go](https://go.dev):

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
