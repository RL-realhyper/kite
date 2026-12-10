export type ChangeKind = 'Added' | 'Changed' | 'Fixed' | 'Security';

export interface ChangelogDay {
  date: string;
  changes: Partial<Record<ChangeKind, string[]>>;
}

export interface ChangelogRelease {
  version: string;
  status: 'In development' | 'Released';
  date: string;
  days: ChangelogDay[];
}

export const changelog: ChangelogRelease[] = [
  {
    version: '0.1.0 Beta',
    status: 'In development',
    date: '2026-12-09',
    days: [
      {
        date: '2026-12-10',
        changes: {
          Added: [
            'Extensions page with a Developer mode switch. Turning it on shows Load unpacked, Pack extension and Update, plus each extension’s ID and its service worker.',
            'Load unpacked reads the folder’s manifest, name, icon and keyboard shortcuts. Kite runs Manifest V3 extensions.',
            'Extension details: permissions in plain words, site access (when you click it, on sites you choose, or everywhere), private windows, file access and removal.',
            'Keyboard shortcuts for extensions: click a shortcut and press the keys, and choose whether it works only in Kite or everywhere.',
            'Pin extensions to the toolbar from the extensions button, the details page or “Pin new extensions to toolbar”. Right-click a pinned extension to unpin it.',
            'A fuller main menu: new window, new private window, VPN status, sidebar on, auto-hide or off, passwords and autofill, history with recently closed tabs, bookmarks, extensions, zoom with full screen, print, find and edit, save and share, more tools and help.',
            'Per-tab zoom from the menu or with Ctrl and plus, minus or 0.',
            'Private windows: a separate window in the night theme that saves nothing when it closes.',
            'An auto-hiding tab sidebar that slides in when you move to the left edge.',
            'OLED theme: true black so OLED pixels switch off, softer white text, no glows or shadows, and a dimmer starry sky on the new tab page.',
            'Your passwords, passkeys, payment cards, addresses and sign-in cookies are encrypted with AES-256-GCM using a key sealed by your device’s security chip (TPM on Windows and Linux, Secure Enclave on Mac), so a copy of your files can’t be read on another computer.',
            'Device protection card in Settings › Passwords and autofill, with an option to confirm it’s you before passwords and cards are shown or filled.',
            'Show and copy buttons on saved passwords now work, and passwords hide again after 20 seconds.',
            'The kite on the new tab page now matches the version you run: blue for Kite, lavender for Beta and dawn colours for Nightly.',
            'Ctrl+N, Ctrl+Shift+N, Ctrl+H, Ctrl+D, Ctrl+J and Ctrl+, shortcuts.',
          ],
          Changed: [
            'The VPN panel’s kite now has panels, spars and a ribboned tail, flies on a string tied to the power button and sways while you’re connected, with clouds drifting by.',
            'The address bar keeps the Shield count and bookmark button while you type, shows a search icon, and has a softer outline instead of a glow.',
            'The new tab button now sits right after your last tab.',
            'Browser shortcuts now work inside the new tab page, Settings, Downloads and Extensions too.',
            'Changing a setting now updates every open Kite page straight away.',
            'Kite’s source code is now on GitHub, with the kite logo on the project page.',
            'An automatic Linux build for Kite Beta on GitHub’s free build machines. It builds the engine in five-hour parts, names it Kite Beta with its own icon and profile folder, packages an AppImage and a tarball with SHA-256 checksums and build attestations, and saves them as a draft pre-release for review.',
            'The first release will be Kite Beta. The download page now says so and explains what Beta means; Kite itself follows once Beta’s bugs are fixed.',
            'Kite Nightly: an automatic Linux build from the newest code every night there are new changes, named Kite Nightly with its own icon and profile folder, published as a rolling pre-release. Kite Beta now builds when its version number changes.',
            'The download page and FAQ explain Kite, Kite Beta and Kite Nightly, and show the latest Nightly once one has finished.',
            'The download page now has its own section for Windows, macOS and Linux, with each installer (Installer, MSI, portable ZIP, disk image, AppImage, tarball, deb, rpm and Flatpak) on its own row with a button per processor type. Your system’s section comes first, and quick links jump between sections.',
            'The download cards on the home page now lead to their platform’s section on the download page.',
            'Automatic builds for Windows (x64 and Arm64: installer and portable zip) and macOS (Apple silicon and Intel: disk image), for both Beta and Nightly, on GitHub’s free build machines. Each is named Kite Beta or Kite Nightly with its own icon, profile folder, Start menu entry and file associations, so it installs next to other browsers.',
            'Windows uses the transparent kite for the taskbar and the full tile for the Start menu. macOS builds are ad-hoc signed instead of using a paid Apple certificate, so the first launch needs Open Anyway.',
            'Every build’s files get SHA-256 checksums per platform and build attestations. Nightly has its own rolling pre-release for each platform.',
            'A web prototype of the Kite window (npm run prototype) to try tabs, the new tab page, settings, downloads, extensions and the VPN panel before the installers are ready. Websites open as sample pages with a link to the real site.',
            'Import cards show the same Kite browser icon for every browser instead of other companies’ logos.',
          ],
          Fixed: [
            'Opening many tabs no longer pushes the toolbar and page past the right edge of the window.',
            'Clicking the address bar now puts the cursor in it straight away.',
            'The website build no longer fails when no site address is configured.',
          ],
        },
      },
      {
        date: '2026-12-09',
        changes: {
          Added: [
            'The browser window: a tab strip with pinned tabs, tab groups you can name, colour, collapse and drag tabs into, and tabs that pop in when opened and drift away when closed.',
            'Tabs you open from a page join a group with it automatically.',
            'Drag tabs to reorder them, with neighbouring tabs gliding out of the way. Right-click a tab or group for more options.',
            'Sleeping tabs fade and show a moon while Memory Saver rests them.',
            'Toolbar and address bar with back, forward and reload, a live blocked-tracker count, and a glowing progress line while pages load.',
            'Shield panel with a per-site switch, a counter that ticks up, and one-click repair for broken sites.',
            'VPN panel: the kite lifts off and the sky turns to sunrise when you connect, and glides back down when you disconnect.',
            'Main menu and a downloads bubble with live MB/s.',
            'Keyboard shortcuts: Ctrl+T, Ctrl+W, Ctrl+Shift+T to reopen a closed tab, Ctrl+Tab, Ctrl+1 to 9 and Ctrl+L.',
            'If Kite closes unexpectedly, your tabs and groups come back with a short note saying so.',
            'New tab page with a live sky that follows the time of day, from dawn through golden hour and twilight to a starry night, with drifting clouds, a floating kite, a greeting, a clock, search and shortcuts.',
            'Customize panel on the new tab page for the sky, greeting, clock, shortcuts and more.',
            'Source code page with the full source as a .tar.gz, its SHA-256, and a browser for every file.',
            'Website: home page with a live sky, a tracker-blocking demo and a fingerprint demo; download page that recognises your system; features, privacy, VPN, docs, security, press kit and about pages.',
            'Install guides for Windows, macOS and Linux, a download verification guide, build instructions and an FAQ.',
            'Downloads page with live speed in MB/s, total speed, time left, pause, resume, cancel and retry.',
            'Settings with 17 sections and search across every option.',
            'Import bookmarks, history and search engines from Chrome, Edge, Brave and Firefox, from a bookmarks file or from any browser profile folder, with undo. Each browser shows its own icon from your computer.',
            'Delete browsing data for any time range, including cached files, with the amount of space it frees.',
            'Sync between your devices without an account, using a private 12-word code and end-to-end AES-256 encryption.',
            'AES-256 encryption for saved passwords, cards, addresses and cookies, with an optional master password and a system sign-in lock.',
            'Tab groups that form on their own, crash restore, and a smart Memory Saver that never sleeps tabs playing audio, in a call or holding unsaved text.',
            'Accessibility section with high contrast, reduced transparency, colour filters, a readability font, spacing controls, caret browsing, paused animations, autoplay control, captions and read-aloud.',
            'Languages, on-device spell check and on-device translation settings.',
            'Chrome Web Store extension support.',
            'Personalization: themes, accent colours that stay readable, new-tab skies, density, corner style, interface size and a toolbar you arrange yourself.',
            'Save your whole setup to a file and load it on another computer.',
            'App icons for Stable, Beta and Nightly, each with its own sky, for Windows, macOS and Linux.',
            'A transparent kite icon for the Windows taskbar.',
            'The kite mark in colour, dark and single-colour versions.',
            '56 original icons on a 24px grid.',
            'Design system with Day, Twilight and High-contrast themes, type, spacing, shadows, glass and motion settings.',
            'Automatic contrast checks that keep text readable in every theme.',
          ],
          Changed: [
            'The website and the new tab page now share one sky engine, so the website’s Twilight sky has twinkling stars too.',
            'The app icon is now a minimal sky with a larger, centred kite.',
            'Filled buttons and switches use a slightly deeper blue so the text on them is easier to read.',
            'The changelog now shows the date of every change.',
            'The “Download Kite” button on the home page no longer follows your mouse.',
            'Shortcut icons and the search engine button on the new tab page are now frosted glass, and the search box has more room.',
            'The new tab page now matches its design: a calm greeting, a glass search box with a proper search engine menu, and lavender shortcut tiles. The time and date are optional and off by default.',
            'Adding a shortcut now opens a small dialog instead of a form inside the page.',
          ],
          Fixed: [
            'Clicking the new tab search box no longer shows an extra box inside it.',
            'Stars in the night sky are now small and soft instead of square.',
            'The kite on the new tab page now flies instead of sitting in the corner.',
            'Page content on the changelog, docs and other text pages now lines up with the page title.',
            'Options in Settings now have proper padding when you hover over them.',
            'The mobile menu no longer appears on wide screens.',
            'Finished downloads no longer jump above ones still in progress.',
            'The “Kite adjusted this shade” note now only appears when your chosen colour actually needed adjusting.',
          ],
          Security: [
            'Secret scanning blocks account numbers, private keys and access tokens from ever entering the source code.',
          ],
        },
      },
    ],
  },
];
