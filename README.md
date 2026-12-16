<p align="center"><img src="assets/art/banner.png" width="100%" alt="The Kite banner: a blue and pink kite with a ribboned tail flying in a soft blue-to-pink sky"></p>

<h1 align="center">Kite</h1>

<p align="center">A private, calm, Chromium-based browser for Windows, macOS, Linux and Android.</p>

Kite blocks ads and trackers in the network layer, makes fingerprinting harder, cleans tracking codes out of links and lets you change how it looks. A VPN that works with your own Mullvad account, and sync without an account, are on their way.

Kite is in early development. There are no builds to download yet.

## What's here

| Folder | |
|---|---|
| `chromium-ui/` | The browser's own pages (settings, downloads), built with Lit and TypeScript |
| `tokens/` | Design tokens: colours, type, spacing, motion |
| `assets/` | Icons and artwork |
| `packaging/` | App icons and installers for each platform |
| `tools/` | Build, asset and security scripts |
| `tests/` | Tests |
| `vpn-helper/` | The VPN helper: Mullvad sign-in, WireGuard tunnel and local proxy (Go) |
| `sync-helper/` | The sync helper: 12-word code, encryption, merging and device-to-device transfer (Go) |
| `patches/`, `blocker/`, `motion/` | Coming soon |

## Running it

```sh
npm install
npm run ui:dev
npm test
```

`npm run ui:dev` serves the browser pages at http://localhost:5173 so you can work on them outside the browser.

## Licence

Mozilla Public License 2.0. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Works with Mullvad VPN. Kite is not affiliated with or endorsed by Mullvad VPN AB.
