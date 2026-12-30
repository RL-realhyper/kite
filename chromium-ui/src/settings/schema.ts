import type { ChoiceOption } from '../components/controls';

import type { Platform } from '../lib/platform';

interface Base {
  label?: string;
  description?: string;
  platforms?: Platform[];
  requires?: string;
  restart?: boolean;
  keywords?: string;
  icon?: string;
}

export type Row =
  | (Base & { kind: 'toggle'; key: string; label: string })
  | (Base & { kind: 'select'; key: string; label: string; options: ChoiceOption[] })
  | (Base & { kind: 'segmented'; key: string; label: string; options: ChoiceOption[] })
  | (Base & { kind: 'radio'; key: string; options: ChoiceOption[] })
  | (Base & { kind: 'slider'; key: string; label: string; min: number; max: number; step: number; unit: string })
  | (Base & { kind: 'text'; key: string; label: string; placeholder: string })
  | (Base & { kind: 'link'; label: string; action: string; external?: boolean })
  | (Base & { kind: 'button'; label: string; action: string; button: string; tone?: 'primary' | 'secondary' | 'danger' })
  | (Base & { kind: 'sites'; key: string; label: string; empty: string })
  | (Base & { kind: 'widget'; widget: string });

export interface Section { title: string; rows: Row[]; bare?: boolean }
export interface Category { id: string; title: string; icon: string; sections: Section[] }

const o = (value: string, label: string, description?: string): ChoiceOption => ({ value, label, description });

const LANGS = [o('en-US', 'English (United States)'), o('en-GB', 'English (United Kingdom)'), o('de', 'Deutsch'), o('es', 'Español'), o('fr', 'Français'), o('it', 'Italiano'), o('nl', 'Nederlands'), o('pl', 'Polski'), o('pt-BR', 'Português (Brasil)'), o('sv', 'Svenska'), o('tr', 'Türkçe'), o('ar', 'العربية'), o('hi', 'हिन्दी'), o('ja', '日本語'), o('ko', '한국어'), o('zh-CN', '中文（简体）')];

export const CATEGORIES: Category[] = [
  {
    id: 'start', title: 'Get started', icon: 'kite',
    sections: [
      { title: 'Bring your stuff', rows: [{ kind: 'widget', widget: 'kite-import-card', keywords: 'import bookmarks chrome edge brave firefox file folder html history' }] },
      { title: 'Your browser', rows: [
        { kind: 'link', icon: 'profile', label: 'Profiles', description: 'Keep work, home and other people apart, each with their own bookmarks, history and passwords.', action: 'profiles' },
        { kind: 'button', label: 'Make Kite your default browser', description: 'Your system asks you to confirm. Kite never changes this on its own.', action: 'default-browser', button: 'Make default' },
      ] },
      { title: 'When Kite starts', rows: [
        { kind: 'radio', key: 'startup.mode', options: [o('ntp', 'Open the new tab page'), o('restore', 'Continue where you left off', 'Your tabs and tab groups come back exactly as they were.'), o('pages', 'Open specific pages')] },
        { kind: 'toggle', key: 'startup.restoreAfterCrash', label: 'Bring back tabs after an unexpected close', description: 'If Kite or your computer shuts down suddenly, your windows, tabs and groups are restored next time.' },
      ] },
    ],
  },
  {
    id: 'profiles', title: 'Profiles', icon: 'profile',
    sections: [
      { title: 'This profile', rows: [
        { kind: 'text', key: 'profile.name', label: 'Name', placeholder: 'Me', keywords: 'profile name person user' },
        { kind: 'widget', widget: 'kite-profile-color', label: 'Colour', description: 'Kite’s buttons and highlights take this colour too, so you can tell windows apart.', keywords: 'profile colour color' },
      ] },
      { title: 'All profiles', rows: [
        { kind: 'widget', widget: 'kite-profile-list', keywords: 'profiles new add create switch person people user account work home remove delete' },
      ] },
    ],
  },
  {
    id: 'appearance', title: 'Appearance', icon: 'sun',
    sections: [
      { title: 'Theme', rows: [
        { kind: 'widget', widget: 'kite-theme-picker', keywords: 'dark light twilight day night high contrast oled black amoled battery' },
        { kind: 'widget', widget: 'kite-accent-picker', label: 'Accent colour', keywords: 'color colour accent' },
      ] },
      { title: 'Layout', rows: [
        { kind: 'segmented', key: 'appearance.density', label: 'Density', options: [o('compact', 'Compact'), o('comfortable', 'Comfortable'), o('spacious', 'Spacious')] },
        { kind: 'segmented', key: 'appearance.corners', label: 'Corners', options: [o('soft', 'Soft'), o('crisp', 'Crisp')] },
        { kind: 'slider', key: 'appearance.uiScale', label: 'Interface size', min: 80, max: 140, step: 5, unit: '%' },
        { kind: 'toggle', key: 'appearance.compactAddressBar', label: 'Compact address bar' },
        { kind: 'select', key: 'appearance.showBookmarksBar', label: 'Bookmarks bar', options: [o('always', 'Always show'), o('ntp', 'Only on the new tab page'), o('never', 'Never')] },
        { kind: 'toggle', key: 'appearance.showHomeButton', label: 'Show home button' },
        { kind: 'segmented', key: 'appearance.homePage', label: 'The home button opens', requires: 'appearance.showHomeButton', options: [o('ntp', 'New tab'), o('page', 'A website')] },
        { kind: 'text', key: 'appearance.homeAddress', label: 'Home page address', placeholder: 'example.com', requires: 'appearance.homePage=page', keywords: 'homepage start page' },
        { kind: 'toggle', key: 'appearance.systemTitleBar', label: 'Use the system title bar and borders', platforms: ['linux'] },
        { kind: 'toggle', key: 'appearance.fullscreenToolbar', label: 'Keep the toolbar visible in full screen', platforms: ['mac'] },
        { kind: 'widget', widget: 'kite-toolbar-editor', label: 'Toolbar buttons', keywords: 'toolbar customize buttons' },
      ] },
      { title: 'Text', rows: [
        { kind: 'select', key: 'appearance.fontStandard', label: 'Page font', options: [o('Plus Jakarta Sans', 'Plus Jakarta Sans'), o('system-ui', 'System font'), o('Georgia', 'Serif'), o('Atkinson Hyperlegible', 'Atkinson Hyperlegible')] },
        { kind: 'slider', key: 'appearance.fontSize', label: 'Font size', min: 12, max: 24, step: 1, unit: 'px' },
        { kind: 'slider', key: 'appearance.minFontSize', label: 'Smallest font size', description: 'Text on pages never gets smaller than this.', min: 0, max: 24, step: 1, unit: 'px' },
        { kind: 'slider', key: 'appearance.pageZoom', label: 'Default page zoom', min: 50, max: 200, step: 10, unit: '%' },
      ] },
      { title: 'Motion and sound', rows: [
        { kind: 'segmented', key: 'appearance.motion', label: 'Motion', options: [o('system', 'Match system'), o('full', 'Full'), o('reduced', 'Reduced'), o('off', 'Off')] },
        { kind: 'toggle', key: 'appearance.sounds', label: 'Soft interface sounds', description: 'Quiet wind-chime sounds when tabs open and the VPN connects.' },
      ] },
      { title: 'Your setup', rows: [
        { kind: 'button', label: 'Save your setup to a file', description: 'Theme, layout and every setting in one file. Keep it as a backup or move it to another computer.', action: 'export-settings', button: 'Save to file' },
        { kind: 'button', label: 'Load a setup file', action: 'import-settings', button: 'Load file' },
      ] },
    ],
  },
  {
    id: 'newtab', title: 'New tab', icon: 'home',
    sections: [
      { title: 'Sky', rows: [{ kind: 'widget', widget: 'kite-sky-picker', keywords: 'wallpaper background image sky' }] },
      { title: 'On the page', rows: [
        { kind: 'toggle', key: 'ntp.greeting', label: 'Greeting' },
        { kind: 'text', key: 'ntp.name', label: 'Greet me as', placeholder: 'Your name', requires: 'ntp.greeting' },
        { kind: 'toggle', key: 'ntp.clock', label: 'Clock' },
        { kind: 'toggle', key: 'ntp.shortcuts', label: 'Shortcuts' },
        { kind: 'segmented', key: 'ntp.shortcutRows', label: 'Shortcut rows', options: [o('1', 'One'), o('2', 'Two')], requires: 'ntp.shortcuts' },
        { kind: 'toggle', key: 'ntp.stats', label: 'Blocked trackers counter' },
        { kind: 'toggle', key: 'ntp.kite', label: 'Floating kite' },
        { kind: 'segmented', key: 'ntp.searchPosition', label: 'Search box', options: [o('center', 'Centre'), o('top', 'Top'), o('hidden', 'Hidden')] },
      ] },
    ],
  },
  {
    id: 'tabs', title: 'Tabs and windows', icon: 'tabs-horizontal',
    sections: [
      { title: 'Tabs', rows: [
        { kind: 'segmented', key: 'tabs.layout', label: 'Tab layout', options: [o('horizontal', 'Horizontal'), o('vertical', 'Vertical')] },
        { kind: 'toggle', key: 'tabs.openOnHover', label: 'Open the folded tab sidebar when you point at it', description: 'For vertical tabs. Fold the sidebar with the button at its top.' },
        { kind: 'toggle', key: 'tabs.autohide', label: 'Hide the folded tab sidebar completely', description: 'Point at the left edge of the window to bring it back.' },
        { kind: 'segmented', key: 'tabs.width', label: 'Tab width', options: [o('narrow', 'Narrow'), o('standard', 'Standard'), o('wide', 'Wide')] },
        { kind: 'select', key: 'tabs.closeButton', label: 'Close button', options: [o('always', 'On every tab'), o('hover', 'When you hover'), o('active', 'Only on the active tab')] },
        { kind: 'toggle', key: 'tabs.hoverPreview', label: 'Preview tabs on hover' },
        { kind: 'select', key: 'tabs.newTabPosition', label: 'Open new tabs', options: [o('after-current', 'Next to the current tab'), o('end', 'At the end')] },
        { kind: 'toggle', key: 'tabs.doubleClickToClose', label: 'Double-click a tab to close it' },
        { kind: 'toggle', key: 'tabs.scrollToSwitch', label: 'Scroll over the tab strip to switch tabs' },
        { kind: 'toggle', key: 'tabs.recentFirst', label: 'Ctrl+Tab goes to the tab you used last', description: 'Turn this off to move through tabs from left to right.' },
        { kind: 'toggle', key: 'tabs.splitByDragging', label: 'Drag a link to the side of the window to open it side by side' },
      ] },
      { title: 'Tab groups', rows: [
        { kind: 'toggle', key: 'tabs.groups.autoGroup', label: 'Group related tabs automatically', description: 'Tabs you open from the same page start a group together. Name it, colour it, or drag tabs out any time.' },
        { kind: 'toggle', key: 'tabs.groups.collapseOnSwitch', label: 'Collapse other groups when you switch' },
        { kind: 'toggle', key: 'tabs.groups.saveOnClose', label: 'Keep closed groups so you can reopen them' },
      ] },
      { title: 'Containers', rows: [
        { kind: 'toggle', key: 'containers.enabled', label: 'Use container tabs', description: 'Each container keeps its own cookies and site data, so a site in your Banking container can’t see what you did in Shopping. Tabs show their container’s colour.' },
        { kind: 'widget', widget: 'kite-containers', requires: 'containers.enabled', keywords: 'containers isolate cookies identity banking shopping work personal' },
      ] },
      { title: 'Windows', rows: [
        { kind: 'toggle', key: 'tabs.closeWindowWithLastTab', label: 'Close the window when its last tab closes' },
        { kind: 'toggle', key: 'tabs.warnOnCloseMany', label: 'Ask before closing a window with several tabs' },
      ] },
    ],
  },
  {
    id: 'shield', title: 'Shield', icon: 'shield-check',
    sections: [
      { title: 'Blocking', rows: [
        { kind: 'segmented', key: 'shield.level', label: 'Protection level', description: 'Strict blocks more but may break a few sites. You can relax it per site from the shield button.', options: [o('standard', 'Standard'), o('strict', 'Strict')] },
        { kind: 'toggle', key: 'shield.trackersAds', label: 'Block trackers and ads' },
        { kind: 'toggle', key: 'shield.cosmetic', label: 'Hide leftover ad spaces', requires: 'shield.trackersAds' },
        { kind: 'toggle', key: 'shield.scriptlets', label: 'Defuse anti-adblock scripts', requires: 'shield.trackersAds' },
        { kind: 'toggle', key: 'shield.cnameUncloak', label: 'Unmask trackers hiding behind first-party names' },
        { kind: 'toggle', key: 'shield.showCounter', label: 'Show the blocked count on the shield button' },
        { kind: 'widget', widget: 'kite-filter-lists', label: 'Filter lists', keywords: 'easylist easyprivacy ublock adguard lists' },
      ] },
      { title: 'Tracking', rows: [
        { kind: 'select', key: 'shield.fingerprinting', label: 'Fingerprinting', description: 'Randomizing makes it harder for sites to recognise you across visits. No browser can make you impossible to fingerprint. Restart Kite after changing this so it applies to every tab.', options: [o('randomize', 'Randomize'), o('strict', 'Strict (may break sites)'), o('off', 'Off')] },
        { kind: 'select', key: 'privacy.webrtcPolicy', label: 'WebRTC leak protection', description: 'Sites can use call features to find your real IP address, even behind a VPN. Kite stops that. Some calls may not connect while this is on.', keywords: 'webrtc ip address leak calls video vpn', options: [o('disable_non_proxied_udp', 'On (recommended)'), o('default_public_interface_only', 'Only hide my home network'), o('default', 'Off')] },
        { kind: 'select', key: 'shield.cookies', label: 'Cookies', options: [o('block-third-party', 'Block cross-site cookies'), o('block-all', 'Block all cookies (breaks most sign-ins)'), o('allow', 'Allow all cookies')] },
        { kind: 'toggle', key: 'shield.stripTrackingParams', label: 'Remove tracking from links', description: 'Strips things like utm_source and fbclid from links you open and copy.' },
        { kind: 'toggle', key: 'shield.redirectAmp', label: 'Skip AMP pages', description: 'Go straight to the publisher’s own page.' },
        { kind: 'toggle', key: 'shield.bounceTracking', label: 'Skip tracking redirects' },
      ] },
      { title: 'Connections', rows: [
        { kind: 'radio', key: 'shield.httpsMode', options: [o('upgrade', 'Upgrade to HTTPS', 'Use a secure connection whenever a site supports it.'), o('only', 'HTTPS only', 'Ask before loading any page that isn’t secure.'), o('off', 'Don’t upgrade')] },
      ] },
    ],
  },
  {
    id: 'privacy', title: 'Privacy and security', icon: 'lock',
    sections: [
      { title: 'Your data', rows: [
        { kind: 'link', label: 'Delete browsing data', description: 'History, cookies, cache and more.', action: 'clear-data', icon: 'trash', keywords: 'clear cache cookies history delete' },
        { kind: 'select', key: 'privacy.historyRetention', label: 'Keep history for', options: [o('1w', '1 week'), o('1m', '1 month'), o('3m', '3 months'), o('1y', '1 year'), o('forever', 'Forever'), o('never', 'Don’t keep history')] },
        { kind: 'toggle', key: 'privacy.clearOnExit', label: 'Delete cookies and cache when Kite closes' },
        { kind: 'widget', widget: 'kite-encryption-card', keywords: 'aes encryption encrypted password saving lock' },
        { kind: 'toggle', key: 'privacy.encryptHistory', label: 'Also encrypt history and bookmarks', description: 'Adds AES-256 encryption to everything in your profile. Startup takes a moment longer.' },
        { kind: 'toggle', key: 'privacy.masterLock', label: 'Lock Kite with your system sign-in', description: 'Uses Windows Hello, Touch ID or your system password.' },
        { kind: 'select', key: 'privacy.masterLockTimeout', label: 'Lock after', requires: 'privacy.masterLock', options: [o('1m', '1 minute away'), o('15m', '15 minutes away'), o('1h', '1 hour away'), o('restart', 'Only when Kite restarts')] },
      ] },
      { title: 'Tracking protection', rows: [
        { kind: 'toggle', key: 'privacy.gpc', label: 'Tell sites not to sell or share my data', description: 'Sends Global Privacy Control, which is legally binding in some places.' },
        { kind: 'toggle', key: 'privacy.doNotTrack', label: 'Also send “Do Not Track”', description: 'Most sites ignore it, and it can make you a little easier to recognise.' },
        { kind: 'toggle', key: 'privacy.languageFingerprint', label: 'Hide my exact language preferences from sites' },
        { kind: 'toggle', key: 'privacy.blockRecall', label: 'Block Windows Recall from capturing Kite', platforms: ['win'] },
        { kind: 'toggle', key: 'privacy.preload', label: 'Preload pages for faster browsing', description: 'Off by default: preloading can contact sites you never visit.' },
        { kind: 'toggle', key: 'privacy.paymentCheck', label: 'Let sites check if you have a saved payment method', description: 'They only learn yes or no, never the card itself.' },
      ] },
      { title: 'Connection', rows: [
        { kind: 'select', key: 'privacy.secureDns', label: 'Secure DNS', description: 'Encrypts the list of sites you look up. If the server you choose can’t be reached, pages won’t load until you switch back.', options: [o('mullvad', 'Mullvad DNS'), o('quad9', 'Quad9'), o('custom', 'Custom'), o('system', 'Use my system’s DNS')] },
        { kind: 'text', key: 'privacy.secureDnsCustom', label: 'Custom DNS-over-HTTPS address', placeholder: 'https://dns.example/dns-query', requires: 'privacy.secureDns=custom' },
      ] },
      { title: 'Security', rows: [
        { kind: 'radio', key: 'privacy.safeBrowsing', options: [o('local', 'Local protection', 'Checks sites against a list stored on your device. Nothing is sent anywhere.'), o('off', 'Off')] },
        { kind: 'link', label: 'Site permissions', description: 'Location, camera, microphone, notifications, pop-ups and more.', action: 'site-settings', icon: 'filter' },
        { kind: 'button', label: 'Run a safety check', description: 'Looks for weak or reused passwords, risky extensions and pending updates.', action: 'safety-check', button: 'Check now' },
      ] },
      { title: 'Data collection', rows: [{ kind: 'widget', widget: 'kite-no-data-card', keywords: 'telemetry analytics crash reports data collection' }] },
    ],
  },
  {
    id: 'passwords', title: 'Passwords and autofill', icon: 'key',
    sections: [
      { title: 'Device protection', rows: [
        { kind: 'widget', widget: 'kite-vault-status', keywords: 'encryption tpm secure enclave security chip hardware aes cards passkeys addresses' },
        { kind: 'toggle', key: 'vault.requireDeviceAuth', label: 'Confirm it’s you before showing or filling passwords and cards', description: 'Uses Windows Hello, Touch ID or your system password.' },
        { kind: 'select', key: 'vault.lockAfter', label: 'Ask again after', options: [o('1', '1 minute'), o('5', '5 minutes'), o('15', '15 minutes'), o('close', 'Kite closes')] },
      ] },
      { title: 'Passwords', rows: [
        { kind: 'toggle', key: 'passwords.offerToSave', label: 'Offer to save passwords' },
        { kind: 'toggle', key: 'passwords.autoSignIn', label: 'Sign in automatically' },
        { kind: 'toggle', key: 'passwords.masterPassword', label: 'Ask for a password before using saved ones', description: 'Everything here is already locked to this device. This adds a second key that only you know.' },
        { kind: 'toggle', key: 'passwords.checkReuse', label: 'Warn me about reused passwords' },
        { kind: 'toggle', key: 'passwords.breachCheck', label: 'Warn me about passwords found in data breaches', description: 'Checks your saved passwords against a list of 100,000 commonly leaked passwords that comes with Kite. Nothing leaves your device.' },
        { kind: 'toggle', key: 'passwords.breachOnline', label: 'Also check the full Have I Been Pwned database', requires: 'passwords.breachCheck', description: 'Kite sends only the first 5 characters of each password’s SHA-1 hash to api.pwnedpasswords.com and compares the answers on your device. Your passwords and their full hashes never leave Kite. Off by default because it contacts a third party.' },
        { kind: 'widget', widget: 'kite-password-list', keywords: 'saved passwords logins' },
      ] },
      { title: 'Autofill', rows: [
        { kind: 'toggle', key: 'autofill.addresses', label: 'Save and fill addresses' },
        { kind: 'toggle', key: 'autofill.cards', label: 'Save and fill payment cards', description: 'Card numbers are encrypted and need your system sign-in before they’re filled.' },
      ] },
    ],
  },
  {
    id: 'vpn', title: 'VPN', icon: 'vpn',
    sections: [
      { title: 'Mullvad account', rows: [{ kind: 'widget', widget: 'kite-vpn-account', keywords: 'mullvad account number vpn' }] },
      { title: 'Connection', rows: [
        { kind: 'toggle', key: 'vpn.autoConnect', label: 'Connect when Kite starts' },
        { kind: 'select', key: 'vpn.location', label: 'Location', options: [o('fastest', 'Fastest'), o('se-sto', 'Sweden · Stockholm'), o('ch-zrh', 'Switzerland · Zurich'), o('de-fra', 'Germany · Frankfurt'), o('nl-ams', 'Netherlands · Amsterdam'), o('us-nyc', 'United States · New York'), o('jp-tyo', 'Japan · Tokyo')] },
        { kind: 'select', key: 'vpn.obfuscation', label: 'Get past restrictive networks', options: [o('auto', 'Automatic'), o('off', 'Off'), o('udp2tcp', 'UDP over TCP'), o('shadowsocks', 'Shadowsocks')] },
        { kind: 'toggle', key: 'vpn.perWindow', label: 'Choose VPN per window' },
        { kind: 'toggle', key: 'vpn.notifications', label: 'Tell me when the VPN connects or drops' },
      ] },
      { title: 'About the VPN', rows: [{ kind: 'widget', widget: 'kite-vpn-note' }] },
    ],
  },
  {
    id: 'sync', title: 'Sync', icon: 'cloud',
    sections: [
      { title: 'Your devices', rows: [{ kind: 'widget', widget: 'kite-sync-panel', keywords: 'sync devices code chain' }] },
      { title: 'What to sync', rows: [
        { kind: 'radio', key: 'sync.mode', options: [o('everything', 'Sync everything'), o('custom', 'Choose what to sync')] },
        { kind: 'widget', widget: 'kite-sync-types' },
        { kind: 'select', key: 'sync.transport', label: 'How devices reach each other', options: [o('lan', 'Directly, when they’re on the same network'), o('folder', 'Through a folder I already sync'), o('both', 'Both')] },
      ] },
    ],
  },
  {
    id: 'vane', title: 'Vane account', icon: 'vane',
    sections: [
      { title: 'Your account', rows: [{ kind: 'widget', widget: 'kite-vane-account', keywords: 'vane account sign in login luma void profile' }] },
    ],
  },
  {
    id: 'search', title: 'Search', icon: 'search',
    sections: [
      { title: 'Search engine', rows: [
        { kind: 'select', key: 'search.engine', label: 'Search engine', options: [o('duckduckgo', 'DuckDuckGo'), o('brave', 'Brave Search'), o('startpage', 'Startpage'), o('mojeek', 'Mojeek'), o('google', 'Google')] },
        { kind: 'select', key: 'search.privateEngine', label: 'In private windows', options: [o('duckduckgo', 'DuckDuckGo'), o('startpage', 'Startpage'), o('mojeek', 'Mojeek'), o('same', 'Same as normal windows')] },
        { kind: 'toggle', key: 'search.suggestions', label: 'Show search suggestions as you type', description: 'Your search engine sees what you type in the address bar while you type it, without cookies. Never in private windows. When this is off, Kite only suggests from your own history and bookmarks.', keywords: 'autocomplete address bar' },
        { kind: 'link', label: 'Manage search engines and site search', action: 'search-engines' },
      ] },
    ],
  },
  {
    id: 'extensions', title: 'Extensions', icon: 'extensions',
    sections: [
      { title: 'Extensions', rows: [
        { kind: 'toggle', key: 'extensions.webStore', label: 'Install extensions from the Chrome Web Store', description: 'Kite runs the same extensions as Chrome. Kite only checks the store for updates when you have store extensions installed.' },
        { kind: 'toggle', key: 'extensions.allowInPrivate', label: 'Allow extensions in private windows by default' },
        { kind: 'toggle', key: 'extensions.showToolbarButton', label: 'Show the extensions button' },
        { kind: 'link', label: 'Manage extensions', action: 'manage-extensions' },
        { kind: 'link', label: 'Extension keyboard shortcuts', action: 'extension-shortcuts' },
        { kind: 'link', label: 'Get more extensions', description: 'Opens the Chrome Web Store', action: 'open-web-store', external: true },
      ] },
    ],
  },
  {
    id: 'languages', title: 'Languages', icon: 'globe',
    sections: [
      { title: 'Languages', rows: [
        { kind: 'widget', widget: 'kite-ui-language', label: 'Kite’s language', keywords: 'display language translate menus' },
        { kind: 'widget', widget: 'kite-language-list', label: 'Languages you read', keywords: 'preferred languages accept-language' },
      ] },
      { title: 'Spell check', rows: [
        { kind: 'toggle', key: 'languages.spellcheck', label: 'Check spelling as I type', description: 'Dictionaries are stored on your device. Nothing you type is sent anywhere.' },
        { kind: 'widget', widget: 'kite-spellcheck-langs', requires: 'languages.spellcheck' },
        { kind: 'widget', widget: 'kite-spelling-words', label: 'Your words', description: 'Names and words Kite never marks as mistakes.', requires: 'languages.spellcheck', keywords: 'custom dictionary words' },
      ] },
      { title: 'Translation', rows: [
        { kind: 'toggle', key: 'languages.translate', label: 'Offer to translate pages', description: 'Pages are translated on this device, so nobody sees what you read. Kite downloads the files for a language the first time you use it, about 15 to 40 MB each.' },
        { kind: 'toggle', key: 'languages.translateAuto', label: 'Translate without asking', description: 'Every page in another language is translated as it opens, except in private windows.', requires: 'languages.translate' },
        { kind: 'select', key: 'languages.translateTarget', label: 'Translate into', options: LANGS, requires: 'languages.translate' },
        { kind: 'widget', widget: 'kite-translate-lists', requires: 'languages.translate' },
      ] },
    ],
  },
  {
    id: 'downloads', title: 'Downloads', icon: 'downloads',
    sections: [
      { title: 'Downloads', rows: [
        { kind: 'widget', widget: 'kite-download-location', label: 'Save files to' },
        { kind: 'toggle', key: 'downloads.askWhere', label: 'Ask where to save each file' },
        { kind: 'toggle', key: 'downloads.openWhenDone', label: 'Open files when they finish' },
        { kind: 'toggle', key: 'downloads.showBubble', label: 'Show download progress in the toolbar' },
        { kind: 'toggle', key: 'downloads.showSpeed', label: 'Show download speed (MB/s)' },
        { kind: 'toggle', key: 'downloads.parallel', label: 'Download large files over several connections', description: 'Usually faster on quick connections.' },
        { kind: 'toggle', key: 'downloads.showWhenDone', label: 'Show downloads when they finish' },
        { kind: 'toggle', key: 'downloads.savePdf', label: 'Download PDF files instead of opening them in Kite' },
        { kind: 'toggle', key: 'downloads.blockInsecure', label: 'Block downloads that aren’t secure' },
      ] },
    ],
  },
  {
    id: 'a11y', title: 'Accessibility', icon: 'eye',
    sections: [
      { title: 'Seeing', rows: [
        { kind: 'toggle', key: 'a11y.forceHighContrast', label: 'High contrast', description: 'Strong colours, solid backgrounds and thick focus outlines across Kite.' },
        { kind: 'toggle', key: 'a11y.reduceTransparency', label: 'Reduce transparency', description: 'Replaces frosted glass with solid surfaces.' },
        { kind: 'select', key: 'a11y.colorFilter', label: 'Colour filter', options: [o('none', 'None'), o('protanopia', 'Red–green (protanopia)'), o('deuteranopia', 'Red–green (deuteranopia)'), o('tritanopia', 'Blue–yellow (tritanopia)'), o('grayscale', 'Grayscale')] },
        { kind: 'toggle', key: 'a11y.readableFont', label: 'Use a font designed for readability', description: 'Switches Kite to Atkinson Hyperlegible.' },
        { kind: 'toggle', key: 'a11y.underlineLinks', label: 'Always underline links' },
        { kind: 'slider', key: 'a11y.lineSpacing', label: 'Line spacing on pages', min: 100, max: 200, step: 10, unit: '%' },
        { kind: 'slider', key: 'a11y.letterSpacing', label: 'Letter spacing on pages', min: 0, max: 20, step: 2, unit: '%' },
        { kind: 'toggle', key: 'a11y.zoomTextOnly', label: 'Zoom text only, not images' },
        { kind: 'select', key: 'a11y.cursorSize', label: 'Text cursor', options: [o('default', 'Default'), o('thick', 'Thick'), o('extra', 'Extra thick')] },
      ] },
      { title: 'Moving around', rows: [
        { kind: 'toggle', key: 'a11y.focusHighlight', label: 'Highlight the focused item', description: 'A bold outline follows your keyboard focus.' },
        { kind: 'toggle', key: 'a11y.caretBrowsing', label: 'Move through pages with a text cursor', description: 'Press F7 to turn this on or off.' },
        { kind: 'toggle', key: 'a11y.tabToLinks', label: 'Tab key moves between links' },
        { kind: 'toggle', key: 'a11y.keyboardHints', label: 'Show keyboard shortcuts in menus and tooltips' },
        { kind: 'toggle', key: 'a11y.swipe', label: 'Swipe to go back and forward' },
      ] },
      { title: 'Motion and media', rows: [
        { kind: 'toggle', key: 'a11y.pauseAnimatedImages', label: 'Pause animated images', description: 'GIFs and animations play only when you click them.' },
        { kind: 'select', key: 'a11y.autoplay', label: 'Autoplay', options: [o('block-audio', 'Block media with sound'), o('block-all', 'Block all autoplay'), o('allow', 'Allow')] },
        { kind: 'toggle', key: 'a11y.captions', label: 'Show captions when a video has them' },
      ] },
      { title: 'Hearing and reading', rows: [
        { kind: 'toggle', key: 'a11y.copyConfirmations', label: 'Confirm when something is copied' },
        { kind: 'select', key: 'a11y.readAloudVoice', label: 'Read aloud voice', description: 'Uses voices installed on your computer.', options: [o('system', 'System default'), o('natural', 'Most natural available')] },
        { kind: 'slider', key: 'a11y.readAloudRate', label: 'Read aloud speed', min: 50, max: 200, step: 10, unit: '%' },
        { kind: 'toggle', key: 'a11y.screenReaderHints', label: 'Extra descriptions for screen readers' },
      ] },
    ],
  },
  {
    id: 'performance', title: 'Performance', icon: 'bolt',
    sections: [
      { title: 'Memory', rows: [
        { kind: 'toggle', key: 'performance.memorySaver', label: 'Memory Saver', description: 'Tabs you haven’t used in a while go to sleep and wake up instantly when you return. Tabs playing audio, in a call, downloading, pinned or holding unsaved text are never put to sleep.' },
        { kind: 'radio', key: 'performance.memorySaverMode', requires: 'performance.memorySaver', options: [o('smart', 'Smart (recommended)', 'Learns which tabs you come back to and how much memory your computer has to spare.'), o('gentle', 'Gentle', 'Only sleeps tabs you haven’t touched for hours.'), o('aggressive', 'Maximum', 'Sleeps background tabs after a few minutes.')] },
        { kind: 'sites', key: 'performance.keepActive', label: 'Always keep these sites awake', empty: 'No sites added', requires: 'performance.memorySaver' },
        { kind: 'toggle', key: 'performance.showSleepingTabs', label: 'Fade sleeping tabs', requires: 'performance.memorySaver' },
      ] },
      { title: 'Power', rows: [
        { kind: 'select', key: 'performance.energySaver', label: 'Energy Saver', description: 'Limits background activity and visual effects to make your battery last longer.', options: [o('battery-low', 'When battery is low'), o('unplugged', 'Whenever unplugged'), o('off', 'Off')] },
        { kind: 'toggle', key: 'performance.backgroundThrottle', label: 'Slow down background tabs' },
        { kind: 'toggle', key: 'performance.efficiencyBadge', label: 'Show how much memory each tab uses on hover' },
        { kind: 'toggle', key: 'performance.slowTabs', label: 'Tell me when a tab slows my computer down', description: 'Kite suggests which tabs to put to sleep.' },
      ] },
    ],
  },
  {
    id: 'system', title: 'System', icon: 'settings',
    sections: [
      { title: 'System', rows: [
        { kind: 'toggle', key: 'performance.gpu', label: 'Use graphics acceleration when available', description: 'Turn this off only if pages flicker or look wrong.', restart: true, keywords: 'hardware acceleration gpu' },
        { kind: 'toggle', key: 'system.background', label: 'Keep Kite running in the background', description: 'Kite stays in your system tray after you close the last window, so notifications and sync keep working and it opens right away. Choose Exit in the tray menu to close it completely.', platforms: ['win', 'linux'], keywords: 'tray close background' },
        { kind: 'toggle', key: 'system.startupBoost', label: 'Start Kite when I sign in to my computer', description: 'It waits in the tray without opening a window.', platforms: ['win'], requires: 'system.background', keywords: 'startup boost autostart' },
        { kind: 'toggle', key: 'system.confirmQuit', label: 'Ask before quitting with ⌘Q', platforms: ['mac'] },
        { kind: 'toggle', key: 'system.fullscreenReminder', label: 'Show “press Esc to exit” in full screen' },
        { kind: 'toggle', key: 'system.mediaKeys', label: 'Control media with keyboard media keys' },
        { kind: 'select', key: 'system.notifications', label: 'Site notifications', options: [o('quiet', 'Quiet: no pop-ups, just a badge'), o('ask', 'Ask each site'), o('block', 'Block all')] },
        { kind: 'toggle', key: 'system.drm', label: 'Play protected content (DRM)', description: 'Some streaming services need this. Kite downloads the decryption module only when you turn it on.' },
        { kind: 'toggle', key: 'system.defaultPrinter', label: 'Print with my computer’s default printer', description: 'Instead of the printer you used last.' },
        { kind: 'link', label: 'Your computer’s proxy settings', action: 'open-proxy', external: true },
        { kind: 'link', label: 'Keyboard shortcuts', action: 'shortcuts' },
      ] },
      { title: 'Updates', rows: [
        { kind: 'toggle', key: 'system.updatesCheck', label: 'Check for new versions', description: 'Once a day Kite reads a small version file from Kite’s own website. Nothing about you is sent: no ID, no cookies, no list of what you browse.' },
        { kind: 'toggle', key: 'system.whatsNew', label: 'Show what’s new after an update', description: 'Opens a tab with the changes the first time you start a new version.' },
        { kind: 'toggle', key: 'system.updatesAuto', label: 'Install updates automatically', description: 'Kite downloads new versions from GitHub, checks their signature and installs them when you close it.' },
        { kind: 'select', key: 'system.updatesChannel', label: 'Release channel', options: [o('stable', 'Stable'), o('beta', 'Beta'), o('nightly', 'Nightly')] },
      ] },
      { title: 'Reset', rows: [
        { kind: 'button', label: 'Reset settings to their defaults', description: 'Bookmarks, history and passwords are kept.', action: 'reset', button: 'Reset', tone: 'danger' },
      ] },
    ],
  },
  {
    id: 'about', title: 'About Kite', icon: 'info',
    sections: [{ title: 'About Kite', rows: [{ kind: 'widget', widget: 'kite-about-card', keywords: 'version update chromium' }] }],
  },
];
