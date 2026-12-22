# Third-party notices

> Stub. **Nothing below is included in the repository yet.** Each entry is *planned, not yet included*. When a component is added, its full license text goes in `LICENSES/` and its status here changes to "included". License information is from research on 2026-12-09 and must be re-verified when each component is added.

| Component | Use in Kite | License | Status |
|---|---|---|---|
| Chromium 159.0.8154.58 | Browser engine | BSD-3-Clause (plus many bundled third-party licenses, collected at build time) | fetched and compiled by the Linux and Windows builds (macOS uses 158.0.8127.88 until its build scripts catch up); not stored in this repository |
| ungoogled-chromium 159.0.8154.58-1 and ungoogled-chromium-portablelinux | De-Googling patches, Linux build container and scripts | BSD-3-Clause | used by the Linux builds at a pinned commit; not stored in this repository |
| ungoogled-chromium-windows 159.0.8154.58-1.1 | Windows build scripts, patches and installer packaging | BSD-3-Clause | used by the Windows builds at a pinned commit; not stored in this repository |
| ungoogled-chromium-macos 158.0.8127.88-1.1 | macOS build scripts, patches and the app entitlements used for ad-hoc signing | BSD-3-Clause | used by the macOS builds at a pinned commit; not stored in this repository |
| Chromium for Android (chromium/src 159.0.8154.58) | The Android browser engine and app, with the ungoogled-chromium patches applied | BSD-3-Clause and the licences in its tree | fetched by the Android builds; not stored in this repository |
| SecLists Pwdb_top-100000 password list (commit 913b327) | Offline breached-password check; shipped only as a Bloom filter built from the list (chromium-ui/public/breached-passwords.bloom) | MIT (LICENSES/SecLists-MIT.txt) | included |
| Zypak, from Flathub’s Chromium BaseApp 25.08 | Lets Chromium’s sandbox run inside Flatpak | BSD-3-Clause | included in the Flatpak package |
| adblock-rust (Brave) | Native content blocker | MPL-2.0 | planned, not yet included |
| Brave adblock cxx bridge (if ported) | Rust ↔ C++ glue | MPL-2.0 | planned, not yet included |
| wireguard-go | Userspace WireGuard in the VPN helper (`vpn-helper/`) | MIT (LICENSES/wireguard-go-MIT.txt) | included |
| golang.org/x/crypto, net, sys and time | Go support libraries in the VPN helper | BSD-3-Clause (LICENSES/Go-BSD-3-Clause.txt) | included |
| google/btree | Data structure used by gVisor in the VPN helper | Apache-2.0 (LICENSES/btree-Apache-2.0.txt) | included |
| gVisor (netstack) | Userspace network stack in the VPN helper | Apache-2.0 (LICENSES/gVisor-Apache-2.0.txt) | included |
| BIP-39 English word list (github.com/bitcoin/bips) | The 2,048 words that sync codes are made from (`sync-helper/code/words.txt`) | MIT | included |
| udp-over-tcp (Mullvad) | Protocol reference for udp2tcp obfuscation | MIT OR Apache-2.0 | reference only, not included |
| Plus Jakarta Sans | UI font (self-hosted) | SIL OFL 1.1 (LICENSES/PlusJakartaSans-OFL.txt) | included in the website, in Kite’s built-in pages and in the desktop browser’s window |
| Bergamot translator and Firefox Translations models, by Mozilla and the Bergamot project (github.com/mozilla/translations) | Translates pages on the device: the engine (engine/translator/engine.js and engine.wasm.gz, v0.6.0) and the language files listed in engine/translator/models.json | MPL-2.0 (LICENSE) | the engine is included in the desktop builds; language files are separate downloads |
| Instrument Serif | Display font (self-hosted) | SIL OFL 1.1 (LICENSES/InstrumentSerif-OFL.txt) | included in the website, in Kite’s built-in pages and in the desktop browser’s window |
| Geist Mono | Monospace font (self-hosted) | SIL OFL 1.1 (LICENSES/GeistMono-OFL.txt) | included in the website and in Kite’s built-in pages |
| GitHub mark, from Octicons (github.com/primer/octicons) | The icon on links to Kite’s GitHub page | MIT; the mark is a trademark of GitHub, Inc. and only used to link to GitHub | included in the website |
| Vane “V” mark | Company logo in the website footer (assets/art/vane-mark.svg), redrawn as a vector from a free-to-use picture | Free to use, as stated by Vane Labs; original author and link to be added | included in the website; not covered by Kite’s MPL-2.0 licence |
| EasyList and EasyPrivacy, by the EasyList authors (https://easylist.to/) | Shield’s filter lists, converted to Chromium’s rule format and shipped as separate data files (engine/shield/rules.bin.gz, page-generic.txt and page-sites.txt; versions in engine/shield/rules.json) | CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/), chosen from the lists’ GPLv3 / CC BY-SA 3.0 dual licence; the converted file is under the same licence | included in the desktop builds |
| uBlock filters (incl. Annoyances) | Filter lists (data) | GPLv3 — **license to verify per list** | planned, not yet included |
| AdGuard Tracking Protection / URL Tracking | Filter lists (data) | GPLv3 — **license to verify per list** | planned, not yet included |
| Peter Lowe's list | Filter list (data) | Custom terms — **license to verify** | planned, not yet included |

Filter lists are shipped as separate data files with attribution, not compiled into Kite's MPL-2.0 code.

Mullvad VPN's own application code (GPL-3.0) is **not** used.

"WireGuard" is a registered trademark of Jason A. Donenfeld. "Mullvad" is a trademark of Mullvad VPN AB. Kite is not affiliated with or endorsed by Mullvad VPN AB.
