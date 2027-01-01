export type ChangeKind = 'Added' | 'Changed' | 'Fixed' | 'Security';

export interface ChangelogDay {
  date: string;
  changes: Partial<Record<ChangeKind, string[]>>;
}

export interface ChangelogCategory {
  id: string;
  title: string;
  summary: string;
  icon: string;
  days: ChangelogDay[];
}

export interface ChangelogRelease {
  version: string;
  status: 'In development' | 'Released';
  date: string;
  categories: ChangelogCategory[];
}

export const changelog: ChangelogRelease[] = [
  {
    version: '1.0.4',
    status: 'In development',
    date: '2027-01-01',
    categories: [
      {
        id: 'builds',
        title: 'Builds and source code',
        summary: 'How Kite is built for Windows, macOS, Linux and Android, the Beta and Nightly channels, and the source code.',
        icon: 'tools',
        days: [
          {
            date: '2027-01-01',
            changes: {
              Changed: [
                'Computers get the same version number as phones, and only Kite for phones and tablets changes this time',
              ],
            },
          },
        ],
      },
      {
        id: 'toolbar',
        title: 'Address bar, menu and shortcuts',
        summary: 'The toolbar, the main menu, zoom and keyboard shortcuts.',
        icon: 'search',
        days: [
          {
            date: '2027-01-01',
            changes: {
              Changed: [
                'Android: pressing the address bar shows the pages you visited last, right above the bar',
                'Android: the suggestions are calmer, without arrows, and the X always closes the search',
                'Android: pages are drawn the same way on every phone, so videos in HDR can look less bright than before',
              ],
              Fixed: [
                'Android: the address bar keeps its frosted glass on a page that is not moving. On newer phones it turned see-through after a few seconds',
              ],
            },
          },
        ],
      },
      {
        id: 'tabs',
        title: 'Tabs and windows',
        summary: 'The tab strip, tab groups, sidebar, private windows and crash restore.',
        icon: 'tab',
        days: [
          {
            date: '2027-01-01',
            changes: {
              Changed: [
                'Android: the tab overview opens and closes with a soft blur',
              ],
            },
          },
        ],
      },
    ],
  },
  {
    version: '1.0.3',
    status: 'Released',
    date: '2027-01-01',
    categories: [
      {
        id: 'builds',
        title: 'Builds and source code',
        summary: 'How Kite is built for Windows, macOS, Linux and Android, the Beta and Nightly channels, and the source code.',
        icon: 'tools',
        days: [
          {
            date: '2027-01-01',
            changes: {
              Added: [
                'What’s new opens by itself after every update. You can turn that off in Settings',
              ],
              Fixed: [
                'Android knows its own version again. Before, it offered the same update over and over, even after it was installed',
                'Android always installs the newest version, also when it has been offering an older one',
                'Android keeps downloading an update when the screen turns off or you switch to another app',
                'On computers only the newest update is installed when two are waiting',
              ],
            },
          },
        ],
      },
      {
        id: 'toolbar',
        title: 'Address bar, menu and shortcuts',
        summary: 'The toolbar, the main menu, zoom and keyboard shortcuts.',
        icon: 'search',
        days: [
          {
            date: '2027-01-01',
            changes: {
              Fixed: [
                'Android: no more black line or white strip around the address bar on the home page',
              ],
            },
          },
        ],
      },
      {
        id: 'website',
        title: 'Website',
        summary: 'The download page, docs, changelog and the rest of this site.',
        icon: 'globe',
        days: [
          {
            date: '2027-01-01',
            changes: {
              Fixed: [
                'A page you left open loads the newest version by itself, so you never download an old one',
              ],
            },
          },
        ],
      },
    ],
  },
  {
    version: '1.0.2',
    status: 'Released',
    date: '2027-01-01',
    categories: [
      {
        id: 'settings',
        title: 'Settings and personalization',
        summary: 'Settings, themes, accessibility, languages and importing from other browsers.',
        icon: 'settings',
        days: [
          {
            date: '2026-12-31',
            changes: {
              Fixed: [
                'Settings no longer says that the filter lists update from Kite’s servers. They come with Kite',
                'Android: opening the page zoom at an unlucky moment no longer closes Kite',
              ],
            },
          },
        ],
      },
      {
        id: 'downloads',
        title: 'Downloads',
        summary: 'The downloads page and its live speeds.',
        icon: 'downloads',
        days: [
          {
            date: '2026-12-31',
            changes: {
              Fixed: [
                'On computers the downloads panel shows your downloads again. Before, the list could shrink until nothing was left of it',
              ],
            },
          },
        ],
      },
      {
        id: 'builds',
        title: 'Builds and source code',
        summary: 'How Kite is built for Windows, macOS, Linux and Android, the Beta and Nightly channels, and the source code.',
        icon: 'tools',
        days: [
          {
            date: '2026-12-31',
            changes: {
              Changed: [
                'Kite looks for a new version every hour instead of once a day, so updates arrive soon after they’re released',
                'An update that couldn’t be installed is downloaded again after a day at the earliest, so it doesn’t use up your data',
                'Android: before an update, Kite explains what your phone will ask, and a notification tells you when the new version is installed',
              ],
            },
          },
        ],
      },
      {
        id: 'website',
        title: 'Website',
        summary: 'The download page, docs, changelog and the rest of this site.',
        icon: 'globe',
        days: [
          {
            date: '2027-01-01',
            changes: {
              Added: [
                'The website celebrates New Year until 15 January, with fireworks, a city at midnight and a party hat for the kite',
              ],
            },
          },
        ],
      },
    ],
  },
  {
    version: '1.0.1',
    status: 'Released',
    date: '2026-12-31',
    categories: [
      {
        id: 'vpn',
        title: 'VPN',
        summary: 'The VPN panel for your own Mullvad account.',
        icon: 'vpn',
        days: [
          {
            date: '2026-12-31',
            changes: {
              Fixed: [
                'Kite no longer closes on Android 10 when the VPN or Sync helper ends, now on ARM phones and tablets too',
              ],
            },
          },
        ],
      },
      {
        id: 'settings',
        title: 'Settings and personalization',
        summary: 'Settings, themes, accessibility, languages and importing from other browsers.',
        icon: 'settings',
        days: [
          {
            date: '2026-12-31',
            changes: {
              Fixed: [
                'Android on ARM: the page for the toolbar shortcut no longer closes Kite',
                'What’s new no longer says that a finished version is still being worked on',
              ],
            },
          },
        ],
      },
      {
        id: 'privacy',
        title: 'Privacy and security',
        summary: 'Tracker blocking, encryption on your device, sync without an account and clearing data.',
        icon: 'shield-check',
        days: [
          {
            date: '2026-12-31',
            changes: {
              Fixed: [
                'Android on ARM: open tabs no longer keep an old permission to show your IP address in calls',
              ],
            },
          },
        ],
      },
      {
        id: 'builds',
        title: 'Builds and source code',
        summary: 'How Kite is built for Windows, macOS, Linux and Android, the Beta and Nightly channels, and the source code.',
        icon: 'tools',
        days: [
          {
            date: '2026-12-31',
            changes: {
              Fixed: [
                'Kite on Windows really changes to the new version when it updates itself',
                'Windows: an update also installs when you opened Kite again before it was finished. It waits until you close Kite',
                'The Android app for ARM has every fix from 30 and 31 December, which 1.0.0 left out',
              ],
            },
          },
        ],
      },
    ],
  },
  {
    version: '1.0.0',
    status: 'Released',
    date: '2026-12-31',
    categories: [
      {
        id: 'tabs',
        title: 'Tabs and windows',
        summary: 'The tab strip, tab groups, sidebar, private windows and crash restore.',
        icon: 'tab',
        days: [
          {
            date: '2026-12-30',
            changes: {
              Fixed: ['Tablets with an Android older than 12L no longer show a split button that can’t work there'],
            },
          },
          {
            date: '2026-12-25',
            changes: {
              Fixed: ['Kite’s own pages keep their names in the tab list after a restart on Android'],
            },
          },
          {
            date: '2026-12-24',
            changes: {
              Added: ['Android: the private side is always there, and says so when no private tab is open'],
              Fixed: [
                'Android tablets: reopened tabs are called New tab instead of chrome-native://newtab in the sidebar too.',
                'The plus in the sidebar’s new tab button is no longer squeezed.',
                'Autohide now hides the whole sidebar and slides it out when you move the mouse to the window’s edge.',
                'Reopened tabs on Android are called New tab instead of chrome-native://newtab.','Autohide for the sidebar works right away.'],
              Changed: [
                'The open tab has a fine light edge in dark looks, and the lines between tabs are gone.',
                'The sidebar has its own buttons on top, taller rows and the new tab button at the bottom.',
                'Private tabs on tablets open in the same window, on their own side of the sidebar.',
                'On tablets, your tabs sit in a new sidebar: normal and private tabs side by side at the top, a New tab row, and buttons for bookmarks, history, downloads and settings.',
                'Android: the menu shows Block an element right away on every site',
                'Android: the tabs screen has a clear title and one switch with your normal and private tabs and how many there are',
                'Switching tabs shows the whole page zooming out in front of the sky, so you see it on white websites too.','New tabs pop in, closed tabs drift away and the others glide into place, in the top bar and in the sidebar.'],
            },
          },
          {
            date: '2026-12-23',
            changes: {
              Changed: [
                'On Android, Incognito tabs are now called private tabs, like in the preview.','Kite no longer shows a yellow bar about reopening your tabs at every start. The switch for it stays in Settings.'],
              Fixed: ['The label of a container tab shows its name again. The text had the same colour as its background.'],
            },
          },
          {
            date: '2026-12-22',
            changes: {
              Fixed: [
                '“Open here” on the Containers page now protects the site from its first second. Until now, ad and tracker blocking only started after you reloaded the page.',
                'A link that opens in a new tab now stays in the container it came from. Before, some links opened outside it, without that container’s sign-ins.',
                'The visible colour edge beside the window buttons is gone when tabs are in the sidebar.'],
              Changed: [
                'On computers, pages now fill the whole window, with no frame around them. On tablets they keep their rounded corners.',
                'Kite opens with the tabs you had when you closed it. You can choose the new tab page or your own pages instead in Settings.',
                'Private tabs have Kite’s night sky. The explanation of what private browsing does and does not hide is still there.','With tabs in the sidebar, the page has the same soft space and rounded corners as with tabs on top.'],
              Added: [
                'After an unexpected close, your tabs come back by themselves instead of asking first. A setting turns this off, and Kite asks again if it closes a second time within a minute.',
                'Pages fade in when they open, and switching tabs zooms in with a soft blur. Both follow your Motion setting.','Workspaces on Android: keep separate sets of tabs for work, travel or reading and switch between them from the menu. Tabs in the set you open load when you tap them, so switching stays quick.'],
            },
          },
          {
            date: '2026-12-21',
            changes: {
              Changed: ['The Workspaces button shows the name of the workspace you are in.'],
            },
          },
          {
            date: '2026-12-17',
            changes: {
              Changed: ['The Workspaces button sits right before your tabs. With tabs in the sidebar it stays in the toolbar.'],
              Added: [
                'Container tabs keep their own cookies and sign-ins, so you can use two accounts on one site or keep your bank apart.',
                'Tabs you open from the same page gather in a group by themselves, and the Shield button shows how much it stopped.',
                'The tab sidebar can hide completely and slide back in when you point at the left edge.',
                'Settings can put your tabs in a sidebar in the real browser. Fold it in, and it opens when you point at it.','Kite’s own tab bar in the real browser: tabs are rounded and stand apart from each other instead of growing out of the toolbar.'],
            },
          },
          {
            date: '2026-12-16',
            changes: {
              Changed: ['Pages keep their round corners while they zoom in and out when you switch tabs.'],
              Added: [
                'Tabs zoom softly into place when you switch, in the real browser on Windows and Linux.',
                'Workspaces for the real desktop browser, from the main menu. Switching saves this window’s tabs and opens the other set.','Workspaces: each one keeps its own tabs and groups, with a name, colour and icon. Switch from the button beside the tabs or with Ctrl Alt and a number, and move a tab across from its right-click menu.'],
            },
          },
          {
            date: '2026-12-11',
            changes: {
              Added: ['Switching tabs in Kite’s interface preview animates: the tab you leave sinks inward, blurs and fades, and the new one grows out from the same spot into full view. Inside the browser itself this comes with the native interface work, because Chromium draws the page area in its own code.'],
            },
          },
          {
            date: '2026-12-10',
            changes: {
              Added: [
                'Container tabs: Personal, Work, Banking and Shopping to start, each with its own colour and icon, and as many more as you like. Tabs show their container’s colour, the address bar shows its name, links stay in the same container, and you can reopen a tab in another container or always open a site in one. Manage them in Settings → Tabs and windows.',
                'A fuller tab menu with more room between items: add to a group or a new group, move to a new window, open in split view, reload, duplicate, pin, mute the tab or the whole site, put a tab to sleep, copy its link, add it to the reading list, bookmark it, close duplicates, other tabs or tabs to the right, reopen a closed tab, bookmark all tabs, and switch to vertical tabs. Muted tabs show a muted speaker.',
                'Private windows: a separate window in the night theme that saves nothing when it closes.',
                'An auto-hiding tab sidebar that slides in when you move to the left edge.',
              ],
              Changed: ['The new tab button now sits right after your last tab.'],
              Fixed: [
                'Sleeping tabs are easy to read: the title stays visible in grey, the group line keeps its colour, and a thin dashed ring around the greyed site icon replaces the moon that used to cover it. Container stripes moved to the top edge so they never cover a group line.','Opening many tabs no longer pushes the toolbar and page past the right edge of the window.'],
            },
          },
          {
            date: '2026-12-09',
            changes: {
              Added: [
                'The browser window: a tab strip with pinned tabs, tab groups you can name, colour, collapse and drag tabs into, and tabs that pop in when opened and drift away when closed.',
                'Tabs you open from a page join a group with it automatically.',
                'Drag tabs to reorder them, with neighbouring tabs gliding out of the way. Right-click a tab or group for more options.',
                'Tab groups that form on their own, and a smart Memory Saver that never sleeps tabs playing audio, in a call or holding unsaved text.',
                'Sleeping tabs fade and show a moon while Memory Saver rests them.',
                'If Kite closes unexpectedly, your tabs and groups come back with a short note saying so.',
              ],
            },
          },
        ],
      },
      {
        id: 'toolbar',
        title: 'Address bar, menu and shortcuts',
        summary: 'The toolbar, the main menu, zoom and keyboard shortcuts.',
        icon: 'search',
        days: [
          {
            date: '2026-12-25',
            changes: {
              Fixed: ['Tap the icon next to the address on a phone to open the site card again; it slides up from the bottom'],
              Changed: ['While you type on a phone, the address field is a round pill and suggestions sit right above it'],
            },
          },
          {
            date: '2026-12-24',
            changes: {
              Fixed: [
                'The tablet address bar says kite://history instead of chrome://history, and the icon for unsafe pages is lighter',
                'The extensions icon sits on the same line as the other buttons.',
                'Screen readers no longer call Kite’s own pages not secure on Android.','The address field in the phone’s glass bar is no longer grey with dark edges in light mode.'],
              Added: [
                'Phones: when you scroll down, the bar shrinks to a small pill with the site’s name. Tap it to get the bar back.',
                'Tablets get Kite’s own menu as a glass card at the top right.','Split view on tablets opens a second Kite window next to this one.'],
              Changed: [
                'Phones: the address bar stays at the bottom while you type, with the suggestions right above it on a calm page.',
                'The address bar, the Shield counter and the buttons use Kite’s own soft colours instead of grey.',
                'On the phone’s home page the search hint sits in the middle of the bar.',
                'The Android menu turns dark while you are in a private tab.',
                'The tablet’s top bar now has the sidebar button, Back, Reload, the address in the middle, split view and the menu.',
                'The scratchpad slides in with a soft blur, and the page no longer jumps.','On Android, the empty address bar says “Search or type URL”, so the text is no longer cut off.'],
            },
          },
          {
            date: '2026-12-23',
            changes: {
              Fixed: ['The extensions button is always in the toolbar, also before you add your first extension.'],
              Changed: [
                'The Android menu looks like the preview now: Share, Save, Find and Reload on top, big buttons for VPN, Shield and private tabs, and everything else tidied under More.',
                'On Android, the bar now has just three things: your tabs, the address and the menu.','Kite’s own pages show as kite:// in the address bar on Android too.'],
            },
          },
          {
            date: '2026-12-22',
            changes: {
              Added: [
                'The screenshot tool on Android. Drag over an area, or take the whole page.',
                'Page translation on Android. It runs on your device, like on computers.',
                'Kite’s own screenshot tool: drag to choose an area or take the whole page, then copy the text, copy the picture or save it. It opens with Ctrl+Shift+S, from the menu or with a right-click on the page.','Your search engine suggests searches in the address bar as you type, with up to six at a time. No cookies are sent with them, private windows never ask, and one switch in Settings turns them off.'],
              Changed: [
                'The icons in the address bar are evenly spaced.',
                'The main menu is shorter: the sidebar switch and page customization each have one place now.',
                'The workspace button shows your workspace’s own colour and icon.',
              ],
              Fixed: [
                'Ctrl+Shift+E opens the notes panel.',
                '“New container tab” and “Sidebar” in the main menu can be clicked again.'],
            },
          },
          {
            date: '2026-12-21',
            changes: {
              Fixed: ['Kite’s toolbar buttons and menu commands did nothing in the first builds. They now call Kite’s own windows directly.'],
              Changed: [
                'The main menu is arranged Kite’s way, with rounder corners, more room and Kite’s own icons.','The toolbar uses Kite’s own drawn icons, with buttons for the scratchpad, Workspaces, the VPN and downloads.'],
              Added: [
                'The Shield button sits in the address bar and shows how much Kite stopped on the page. Its card has the switch for the site and the controls for ads, cookies, scripts and fingerprinting.','Shield, VPN, Workspaces and Downloads open as rounded cards right under their buttons, like in the preview.'],
            },
          },
          {
            date: '2026-12-17',
            changes: {
              Added: [
                'Drag over any part of a page to take a screenshot of it, then copy or save it. Press Ctrl+Shift+S.',
                'The Shield, VPN and Workspaces buttons open a Kite panel beside the page, with your notes and sync in it too.','Buttons for Shield, the VPN and workspaces next to the address bar. The VPN button turns blue once Mullvad has confirmed the connection.'],
            },
          },
          {
            date: '2026-12-16',
            changes: {
              Fixed: ['Long shortcuts in the main menu no longer run past its edge.'],
              Added: [
                'Workspaces, Scratchpad and Shield in the real browser’s main menu.',
                'Look inside files without uploading them: images, audio, video, PDF, Markdown, JSON, tables and text. Drop a file on the window or press Ctrl O.',
                'A scratchpad for quick notes beside the page, encrypted with AES-256 on your device. In a private window notes are never saved.','A bookmarks bar with folders inside folders. Drag to reorder or drop into a folder, right-click to rename or delete, and use the arrow keys to move around. What doesn’t fit goes behind a small arrow.'],
            },
          },
          {
            date: '2026-12-10',
            changes: {
              Added: [
                'A screenshot tool (Ctrl+Shift+S, the camera button or the menu): drag to choose an area or take the whole page, then copy the exact text in it, copy it as a picture or save it.',
                'A fuller main menu: new window, new private window, VPN status, sidebar on, auto-hide or off, passwords and autofill, history with recently closed tabs, bookmarks, extensions, zoom with full screen, print, find and edit, save and share, more tools and help.',
                'Per-tab zoom from the menu or with Ctrl and plus, minus or 0.',
                'Ctrl+N, Ctrl+Shift+N, Ctrl+H, Ctrl+D, Ctrl+J and Ctrl+, shortcuts.',
              ],
              Changed: [
                'The address bar keeps the Shield count and bookmark button while you type, shows a search icon, and has a softer outline instead of a glow.',
                'Browser shortcuts now work inside the new tab page, Settings, Downloads and Extensions too.',
              ],
              Fixed: [
                'The lock and the address in the address bar, and the blocked-tracker count on the shield, now sit exactly in the middle instead of slightly low.', 'The big tracker count in the shield panel uses Kite’s app font (Plus Jakarta Sans) instead of the serif display font.','Clicking the address bar now puts the cursor in it straight away.'],
            },
          },
          {
            date: '2026-12-09',
            changes: {
              Added: [
                'Toolbar and address bar with back, forward and reload, a live blocked-tracker count, and a glowing progress line while pages load.',
                'Main menu and a downloads bubble with live MB/s.',
                'Keyboard shortcuts: Ctrl+T, Ctrl+W, Ctrl+Shift+T to reopen a closed tab, Ctrl+Tab, Ctrl+1 to 9 and Ctrl+L.',
              ],
            },
          },
        ],
      },
      {
        id: 'newtab',
        title: 'New tab page',
        summary: 'The live sky, search, shortcuts and the Customize panel.',
        icon: 'cloud',
        days: [
          {
            date: '2026-12-24',
            changes: {
              Fixed: ['Android: the Add tile shows a plus again.'],
              Changed: [
                'The phone’s home page has tighter spacing, darker site names, and the tracker count at the bottom.','On tablets the home page sits in the middle of the page, with a one-line greeting, a roomy grid of sites and the kite at the top right.'],
              Added: ['Android: four more sites to start with on the home page: Books, Photos, Music and Archive'],
            },
          },
          {
            date: '2026-12-23',
            changes: {
              Fixed: ['On Android, the home page now has the real sky behind it. Chromium was covering it with one flat colour.'],
              Changed: [
                'On Android, your sites sit in a grid of four across, and a card takes you back to the last page you read.','A new Kite on Android starts with Wiki, Maps and Code on the home page, like on a computer.'],
            },
          },
          {
            date: '2026-12-22',
            changes: {
              Added: [
                'Android: the home page can show a new photo from Unsplash every day, with the photographer’s name. It is off until you turn it on.','Photos: the home page can show a new wallpaper from Unsplash each day, with the photographer’s name. It is off until you choose it, because it loads the picture from the internet.'],
              Fixed: [
                'Make it yours changes the home page background in OLED mode too.','The dot between the tracker count and “stays on this device” has the same space on both sides.'],
            },
          },
          {
            date: '2026-12-21',
            changes: {
              Added: [
                'Android: the home page shows how many trackers were blocked this week.','The new tab page shows how many trackers were blocked this week. It is one number per day for seven days, kept only on your device and never counted in private windows.'],
            },
          },
          {
            date: '2026-12-17',
            changes: {
              Fixed: ['The greeting, the time and the sky on the new tab page change exactly with your computer’s clock, also right after it wakes up or when you come back to the tab.'],
            },
          },
          {
            date: '2026-12-16',
            changes: {
              Changed: ['No more “Opening…” message when you open a site.'],
            },
          },
          {
            date: '2026-12-11',
            changes: {
              Fixed: ['Kite’s pages allow their own built-in font files, so no font is blocked when they load.'],
              Changed: [
                'On narrow screens the new tab page’s search box fits the width, and the tracker counter stays on one line in the middle.','The new tab page reads the browser’s real settings, so its search box uses the search engine you picked for the address bar.'],
            },
          },
          {
            date: '2026-12-10',
            changes: {
              Added: [
                'The real browser now opens Kite’s own new tab page, the same sky, search box and shortcuts as the prototype, built into the browser. It hides the blocked-tracker count until Kite Shield is in the browser, and the placeholder shortcuts are gone.','The kite on the new tab page now matches the version you run: blue for Kite, lavender for Beta and dawn colours for Nightly.'],
            },
          },
          {
            date: '2026-12-09',
            changes: {
              Added: [
                'New tab page with a live sky that follows the time of day, from dawn through golden hour and twilight to a starry night, with drifting clouds, a floating kite, a greeting, a clock, search and shortcuts.',
                'Customize panel on the new tab page for the sky, greeting, clock, shortcuts and more.',
              ],
              Changed: [
                'The new tab page now matches its design: a calm greeting, a glass search box with a proper search engine menu, and lavender shortcut tiles. The time and date are optional and off by default.',
                'Shortcut icons and the search engine button on the new tab page are now frosted glass, and the search box has more room.',
                'Adding a shortcut now opens a small dialog instead of a form inside the page.',
                'The website and the new tab page now share one sky engine, so the website’s Twilight sky has twinkling stars too.',
              ],
              Fixed: [
                'Clicking the new tab search box no longer shows an extra box inside it.',
                'Stars in the night sky are now small and soft instead of square.',
                'The kite on the new tab page now flies instead of sitting in the corner.',
              ],
            },
          },
        ],
      },
      {
        id: 'privacy',
        title: 'Privacy and security',
        summary: 'Tracker blocking, encryption on your device, sync without an account and clearing data.',
        icon: 'shield-check',
        days: [
          {
            date: '2026-12-30',
            changes: {
              Fixed: ['Turning the WebRTC leak protection back on for a site also works in tabs that are already open'],
              Added: ['WebRTC leak protection in Shield: websites can’t use calls to find your real IP address. You can allow single sites on the Shield card'],
            },
          },
          {
            date: '2026-12-25',
            changes: {
              Security: [
                'Android: Kite no longer asks Google for a video licence at every fresh start, only when a site really plays protected video','Android: Kite no longer asks Google for Chromium’s settings list on the very first start'],
              Changed: ['The Android app no longer saves pictures of your pages when you leave it, which also made it crash in the background'],
            },
          },
          {
            date: '2026-12-24',
            changes: {
              Fixed: [
                'Shield now blocks ads and trackers on every site in the Android app','On Android, the Google sign-in box is gone from Bookmarks, Recent tabs and History.'],
            },
          },
          {
            date: '2026-12-23',
            changes: {
              Changed: ['On Android, the password warning that needs Google’s servers is gone from the settings. It was already off.'],
              Fixed: [
                'Kite for Android no longer tries to download a list of popular sites when it starts.',
                'On Android, the button to sign in to Google is gone and Kite no longer asks for access to the accounts on your phone.','Google’s Gemini button is switched off for good on Windows, Mac and Android.'],
              Security: [
                'Usage and crash reports can’t be switched on in Kite for Android any more. The switch is gone and the app always answers no.','On Android, your passwords are encrypted with a key that only Android’s own key store can open, and Kite asks for your screen lock before it shows, copies or saves them.'],
            },
          },
          {
            date: '2026-12-22',
            changes: {
              Security: ['Every new profile starts with Kite’s private settings, the same as the first one.'],
              Changed: [
                'The Android app no longer offers Google’s wallpaper collections, so choosing a look for your home page doesn’t contact Google.',
                'The tracker count in the toolbar now keeps counting while you use a page, instead of stopping once the page has loaded.',
                'Sync notices when you move to another network and looks for your devices there, without a restart.'],
              Added: [
                'Container tabs on Android: keep two accounts on the same site apart. The address bar shows which container a tab is in.',
                'When a site can’t be found, the error page can look for older copies of it on the Wayback Machine. The address is only sent if you choose that.',
                'Blocking an element also offers to show everything you hid on that site again.',
                'Android: block an element. Pick it in the menu, tap any part of a page and it stays hidden on that site.',
                'Settings can send website lookups through a secure server of your choice: Mullvad, Quad9 or your own.',
                'Kite Shield has its own switches for ads and trackers and for third-party cookies.',
                'Block any element on a page: right-click it and choose Block this element, or start from Kite Shield. Kite keeps it hidden on that site, and you can show it again at any time.',
                'You can turn fingerprint protection off for a single site in the Shield card, for the few sites that break with it.',
                'Sync on Android: your phone and your computer share bookmarks, settings and open tabs over your own Wi‑Fi, with a private 12-word code and no account. It is still being compiled and has not run on a phone yet.','Kite for Android shows how many trackers and ads were blocked on the page you are on, in the address bar and next to Shield in the menu. It is still being compiled and has not run on a phone yet.'],
            },
          },
          {
            date: '2026-12-21',
            changes: {
              Added: ['Android: a Shield button in the menu turns protection on or off for the site you are on.'],
              Fixed: [
                'Tabs that have no page yet no longer get in the way of the VPN and sync.','Android now builds without code for browser extensions in the download check, which it does not have.'],
            },
          },
          {
            date: '2026-12-17',
            changes: {
              Security: ['Google’s revenue pings are removed from the Android version.'],
              Changed: [
                'On Android, Safe Browsing stays in the app but starts switched off and can’t reach Google.',
                'Pages are translated on your own device now, in 57 languages. Google Translate is gone from Kite.','Shield’s filter lists are up to date as of 17 December.'],
              Added: [
                'Lock your saved passwords with a password of your own. Kite asks once, and new passwords can still be saved while they’re locked.',
                'See how many ads and trackers Shield stopped on a page, and turn it off for one site with a switch.',
                'Kite can now bring over bookmarks with their folders, history, your own search engines and bookmark icons from Chrome, Edge, Brave, Vivaldi, Opera and Chromium, and it lists each of their profiles by name. Everything is read on your device, and the other browser isn’t changed. It comes with the next test builds.',
                'Shield hides the empty boxes that blocked ads leave behind, with more than 30,000 rules from EasyList.','Shield takes ads out of YouTube videos. It worked on every video we tried on the real site, and goes into the next builds.'],
            },
          },
          {
            date: '2026-12-16',
            changes: {
              Security: ['Synced data is encrypted with AES-256 before it leaves a device. It goes directly over your network or through a folder you already sync, and there’s no Kite server.'],
              Changed: ['The check that runs before code is published also blocks personal email addresses, sign-in tokens and more kinds of API key. The whole project history was scanned and is clean.'],
              Added: [
                'Shield, link cleaning and fingerprinting protection are coming to Android.',
                'Sync without an account: share bookmarks, settings and open tabs between your devices with a 12-word code. It isn’t in a finished build yet.',
                'Fingerprinting protection: canvas, graphics and sound tests come out a little different for each site and each session, and sites no longer see your exact graphics card or processor count.',
                'Kite removes tracking codes such as utm_source and fbclid from links you open and copy. It leaves unsubscribe links and sites you’ve switched Shield off for alone.',
                'Site identity for the real desktop browser: choose which browser a site thinks you’re using.',
                'Shield for the real desktop browser: ads and trackers on EasyList and EasyPrivacy are stopped before they load, with a switch for everything and for single sites. The lists ship with Kite, so nothing is downloaded while you browse. It arrives with the next builds once it compiles.','Choose what each site is told about your browser, from the Shield panel. Kite warns that an unusual choice makes you easier to recognise.'],
            },
          },
          {
            date: '2026-12-10',
            changes: {
              Added: [
                'A breached-password check: your saved passwords are compared on your device with 100,000 commonly leaked passwords that ship with Kite. You can also turn on a check against the full Have I Been Pwned database, which sends only the first 5 characters of each password’s SHA-1 hash, never the password.',
                'Kite Shield has controls for each site: trackers and ads (Strict, Standard or Off), block scripts, fingerprint protection, which cookies to block, secure connections, and forget this site when you close it. The count opens a list of what was blocked, Use my defaults undoes your changes, and Filter lists and All settings are one click away.',
                'Your passwords, passkeys, payment cards, addresses and sign-in cookies are encrypted with AES-256-GCM using a key sealed by your device’s security chip (TPM on Windows and Linux, Secure Enclave on Mac), so a copy of your files can’t be read on another computer.',
                'Device protection card in Settings › Passwords and autofill, with an option to confirm it’s you before passwords and cards are shown or filled.',
              ],
              Fixed: ['Show and copy buttons on saved passwords now work, and passwords hide again after 20 seconds.'],
            },
          },
          {
            date: '2026-12-09',
            changes: {
              Added: [
                'Shield panel with a per-site switch, a counter that ticks up, and one-click repair for broken sites.',
                'AES-256 encryption for saved passwords, cards, addresses and cookies, with an optional lock of your own and a system sign-in lock.',
                'Sync between your devices without an account, using a private 12-word code and end-to-end AES-256 encryption.',
                'Delete browsing data for any time range, including cached files, with the amount of space it frees.',
              ],
            },
          },
        ],
      },
      {
        id: 'vpn',
        title: 'VPN',
        summary: 'The VPN panel for your own Mullvad account.',
        icon: 'vpn',
        days: [
          {
            date: '2026-12-31',
            changes: {
              Fixed: ['Kite no longer closes on Android 10 when the VPN or Sync helper ends'],
            },
          },
          {
            date: '2026-12-22',
            changes: {
              Fixed: ['Long labels on the VPN page no longer break in the middle of a word on narrow screens.'],
              Added: ['The VPN on Android: Kite’s own traffic goes through your Mullvad account, and pages wait if the connection drops. It is still being compiled and has not run on a phone yet.'],
            },
          },
          {
            date: '2026-12-17',
            changes: {
              Added: ['The VPN page lists the ways you can pay Mullvad, with the price and the refund rules, as Mullvad states them.'],
            },
          },
          {
            date: '2026-12-16',
            changes: {
              Security: ['Your Mullvad account number is encrypted on your device and only sent to Mullvad, and other people using the same computer can’t use Kite’s tunnel.'],
              Added: [
                'Kite tries the VPN over TCP by itself when a network blocks the normal way.',
                'A kill switch. If the VPN drops, pages, name lookups and calls stop until it’s back.','Kite’s VPN is written: sign in with your own Mullvad account, pick a country or city, and send Kite’s traffic through WireGuard. It isn’t in a finished build yet.'],
            },
          },
          {
            date: '2026-12-10',
            changes: {
              Changed: ['The VPN panel’s kite now has panels, spars and a ribboned tail, flies on a string tied to the power button and sways while you’re connected, with clouds drifting by.'],
            },
          },
          {
            date: '2026-12-09',
            changes: {
              Added: ['VPN panel: the kite lifts off and the sky turns to sunrise when you connect, and glides back down when you disconnect.'],
            },
          },
        ],
      },
      {
        id: 'extensions',
        title: 'Extensions',
        summary: 'Installing, managing, pinning and developing extensions.',
        icon: 'extensions',
        days: [
          {
            date: '2026-12-24',
            changes: {
              Fixed: [
                'The empty Extensions page says where to find extensions again',
                'The search field on the extensions page no longer touches Developer mode.','The developer row on the extensions page no longer covers the sidebar.'],
            },
          },
          {
            date: '2026-12-17',
            changes: {
              Added: [
                'Older Manifest V2 extensions, which Chrome dropped, still work from a file.','Extensions install straight from the Chrome Web Store and stay up to date. Kite checks for updates without Google’s usage ping or sign-in. Goes into the next builds.'],
            },
          },
          {
            date: '2026-12-10',
            changes: {
              Added: [
                'Extensions page with a Developer mode switch. Turning it on shows Load unpacked, Pack extension and Update, plus each extension’s ID and its service worker.',
                'Load unpacked reads the folder’s manifest, name, icon and keyboard shortcuts. Kite runs Manifest V3 extensions.',
                'Extension details: permissions in plain words, site access (when you click it, on sites you choose, or everywhere), private windows, file access and removal.',
                'Keyboard shortcuts for extensions: click a shortcut and press the keys, and choose whether it works only in Kite or everywhere.',
                'Pin extensions to the toolbar from the extensions button, the details page or “Pin new extensions to toolbar”. Right-click a pinned extension to unpin it.',
              ],
            },
          },
          {
            date: '2026-12-09',
            changes: {
              Added: ['Chrome Web Store extension support.'],
            },
          },
        ],
      },
      {
        id: 'settings',
        title: 'Settings and personalization',
        summary: 'Settings, themes, accessibility, languages and importing from other browsers.',
        icon: 'settings',
        days: [
          {
            date: '2026-12-30',
            changes: {
              Added: ['The groundwork for adding a Vane account in Settings. It stays hidden until Vane accounts are online.'],
              Fixed: [
                'Toolbar shortcut in Kite’s settings on Android opens its page instead of closing the app','About shows the same engine number as the version page'],
            },
          },
          {
            date: '2026-12-25',
            changes: {
              Fixed: ['In narrow windows the Tab key no longer jumps into the closed list of sections in Settings'],
            },
          },
          {
            date: '2026-12-24',
            changes: {
              Changed: ['Settings pages slide in and out on phones'],
              Fixed: [
                'The Google services row is gone from the profile page in Settings',
                'The Google services row is gone from the profile settings.','Extensions, history, bookmarks, settings, passwords and certificates are black when you use OLED.'],
            },
          },
          {
            date: '2026-12-23',
            changes: {
              Fixed: ['Settings in the Android menu opens Kite’s own settings. It was still opening the old Chromium ones.'],
              Changed: [
                'On Android phones, Kite’s settings are now one clear list grouped into Look, Privacy, Search, Browsing and Kite, with a search button at the top.',
                'Settings on Android no longer has a Google section, a sign-in row or Developer options. The switch for search suggestions has its own row.','Help on Android opens Kite’s own help pages, and Kite doesn’t ask about notifications when it starts.'],
              Added: ['Password saving on Android. Kite offers to save your sign-ins and fills them in, and a new Passwords page lets you search, copy, change, add and delete them. You can bring passwords from another browser’s file and save yours to one.'],
            },
          },
          {
            date: '2026-12-22',
            changes: {
              Added: [
                'Bookmark files can be imported on Android, with undo.',
                'Kite’s own Settings page on Android, with the parts that apply to phones and tablets. The rest opens Android’s own settings.',
                'Languages have their own place in Kite’s Settings: Kite’s language, the languages you read in your order, spelling languages and your own words. They no longer open Chromium’s page.',
                'Profiles: keep work, home and other people apart, each with their own bookmarks, history, passwords, extensions and settings. Create, open, switch and remove them in Settings or from the menu.',
                'Android: the welcome steps let you turn search suggestions off before you start.',
                'More of Chromium’s options are in Kite’s settings: graphics acceleration, Energy Saver, warnings about slow tabs, tab previews, switching between recent tabs, page zoom, smallest text size, home page, quiet notification requests, PDF handling and the default printer.','Kite can keep running in the background after you close the last window, and start when you sign in to Windows. Both are off until you turn them on.'],
              Fixed: [
                'The colour you pick in the welcome is used on every step, not only on the page where you pick it.',
                'Source code and Open-source licences in Settings → About now open in Kite instead of saying that they open in Kite.','Kite was unpacking the on-device translator twice, so it never started. That part is fixed, and in our latest Linux test a German page was translated into English on the device.'],
              Changed: [
                'The welcome page now sets up more with you: your name and colour, theme, new tab page, tabs on top or at the side, privacy choices and the default browser, with a small preview that changes as you choose.','The “You and Google” settings section is now simply called Profile.'],
            },
          },
          {
            date: '2026-12-21',
            changes: {
              Changed: ['The menu opens Kite’s own Settings, with every section from the preview and links to the pages that still belong to Chromium.'],
              Added: [
                'The welcome pages can import from another browser before you start.',
                'The VPN and sync pages are now inside Settings, and Kite can be made your default browser there.','Bring your bookmarks, history and search engines over from another browser on your computer, or open a bookmark file. Everything stays on your device, and bookmarks can be undone.'],
            },
          },
          {
            date: '2026-12-18',
            changes: {
              Fixed: [
                'The translator page loads its files in a way Chromium allows on Kite’s own pages.','Translating pages on the device works: the translator now gets its files through its page, since Chromium blocks them in the background worker.'],
            },
          },
          {
            date: '2026-12-17',
            changes: {
              Changed: ['The welcome says exactly what can be imported today: Firefox, or a bookmarks file from any browser.'],
              Fixed: [
                'Sentences with a name or number in the middle can be put in the right order in every language.',
                'Only Kite’s own welcome opens on the first start.',
                'The address bar really uses DuckDuckGo by default. Newer Chromium versions ignored the list Kite came with.','The welcome and Kite’s starting settings are built into the browser itself, so they also appear on the Mac and with the normal Windows installer.'],
              Added: [
                'Save your settings to a file and load them again, also on another computer.',
                'Kite can update itself: it downloads new versions, checks that they really come from us and installs them when you close it.',
                'Kite can translate pages with Google Translate, either when you ask or by itself. It’s off until you turn it on, because the text of those pages is sent to Google. It comes with the next test builds.',
                'Kite’s own pages speak German on a computer set to German. More languages follow the same way.',
                'Kite’s own pages, such as the welcome, settings and new tab, can appear in other languages.','Android has its own welcome now: what Kite does, how to get around, and picking a search engine. It replaces Chromium’s start screen.'],
            },
          },
          {
            date: '2026-12-16',
            changes: {
              Added: ['Switches for link cleaning and fingerprinting protection now work in the real browser.'],
              Changed: ['SearXNG is no longer offered as a search engine, because it only works with an instance you run or pick yourself.'],
            },
          },
          {
            date: '2026-12-11',
            changes: {
              Changed: [
                'Settings sections slide in through a soft blur, with their cards arriving one after another, like the welcome screens.','The welcome screens animate: each one slides in through a soft blur with its contents arriving one after another, the kite mark drifts gently, the step dots stretch to show where you are, and the first screen no longer offers Skip. Motion follows your Motion setting.'],
              Added: [
                'A three-step welcome opens the first time Kite starts: what Kite does, bringing bookmarks and passwords from another browser, and picking a search engine. Every step can be skipped.',
                'Kite’s settings page is built into the browser at chrome://kite. It shows only settings that really change the browser: startup, theme and accent, search engine, HTTPS-only, cookies, preloading, WebRTC, passwords, autofill, downloads, translation, spelling, accessibility and Memory Saver, plus links to import your data and to every Chromium setting.','Kite’s own switches in chrome://flags, starting with one that turns Kite’s new tab page off to get Chromium’s plain one back. More arrive with each feature, and every Kite flag really switches something.'],
            },
          },
          {
            date: '2026-12-10',
            changes: {
              Added: [
                'Kite’s starting settings for new profiles on Linux and in the Windows zip and MSI: DuckDuckGo as the search engine (with Brave Search, Startpage and Mojeek to choose from), search suggestions off, HTTPS-only, cross-site cookies blocked, no page preloading, no Google Translate prompts, Kite’s blue as the browser colour, and no first-run import or default-browser prompts.',
                'Kite tells you when a new version is out: an Update button in the toolbar and a short notice under it, with Later to hide it until the next version. It reads one small version file from Kite’s website once a day and sends nothing about you; you can turn it off in Settings → System.',
                'A What’s new tab that opens once after each update, with the highlights and every change grouped like the website changelog. It’s also in the Help menu and on the About page, and you can stop it opening by itself.',
                'The About page shows the real version and channel, and Check for updates works.','OLED theme: true black so OLED pixels switch off, softer white text, no glows or shadows, and a dimmer starry sky on the new tab page.'],
              Changed: [
                'Changing a setting now updates every open Kite page straight away.',
                'Import cards show the same Kite browser icon for every browser instead of other companies’ logos.',
              ],
            },
          },
          {
            date: '2026-12-09',
            changes: {
              Added: [
                'Settings with 17 sections and search across every option.',
                'Personalization: themes, accent colours that stay readable, new-tab skies, density, corner style, interface size and a toolbar you arrange yourself.',
                'Accessibility section with high contrast, reduced transparency, colour filters, a readability font, spacing controls, caret browsing, paused animations, autoplay control, captions and read-aloud.',
                'Languages, on-device spell check and on-device translation settings.',
                'Import bookmarks, history and search engines from Chrome, Edge, Brave and Firefox, from a bookmarks file or from any browser profile folder, with undo.',
                'Save your whole setup to a file and load it on another computer.',
              ],
              Fixed: [
                'Options in Settings now have proper padding when you hover over them.',
                'The “Kite adjusted this shade” note now only appears when your chosen colour actually needed adjusting.',
              ],
            },
          },
        ],
      },
      {
        id: 'downloads',
        title: 'Downloads',
        summary: 'The downloads page and its live speeds.',
        icon: 'downloads',
        days: [
          {
            date: '2026-12-25',
            changes: {
              Changed: ['Android: every download is a plain row with a rounded icon, also pictures, videos and music'],
              Added: [
                'Android: the downloads page shows how much room your files take and how much is still free, with a small bar',
                'Android: “Clear” empties the list of downloads with one tap; your files stay on the device, and you can undo it','Android: slide a download to the right to open it, or to keep it if it could be harmful. Slide it to the left to take it off the list or delete the file. Both can be undone'],
            },
          },
          {
            date: '2026-12-22',
            changes: {
              Changed: ['Downloads save straight to your Downloads folder instead of asking where to save each file. You can turn the question back on in Settings.'],
            },
          },
          {
            date: '2026-12-21',
            changes: {
              Changed: ['The Downloads page in the real browser is now the one from the preview, with search, filters and live MB/s.'],
              Added: ['The Downloads card shows speed, time left and size for each file, with pause, resume, cancel, retry, open and show in folder.'],
            },
          },
          {
            date: '2026-12-09',
            changes: {
              Added: ['Downloads page with live speed in MB/s, total speed, time left, pause, resume, cancel and retry.'],
              Fixed: ['Finished downloads no longer jump above ones still in progress.'],
            },
          },
        ],
      },
      {
        id: 'design',
        title: 'Design and icons',
        summary: 'The design system, themes, the kite mark and app icons.',
        icon: 'sparkle',
        days: [
          {
            date: '2026-12-30',
            changes: {
              Fixed: [
                'The page menu on Android tablets no longer lists things that need a Google account','Texts that still called the browser Chrome now say Kite, on every system and in every language'],
            },
          },
          {
            date: '2026-12-25',
            changes: {
              Changed: [
                'Android: Bookmarks have plain folder icons with the number of pages and an arrow, and History has lighter remove buttons and simply says “Today”',
                'Android: History has “Clear” next to its title, and the long note above the list is gone',
                'Android phones: Settings and every Kite page fill the screen with a back arrow and no address bar',
                'Android tablets: History, Bookmarks, Downloads, Settings, passwords and every Kite page open in a floating card on the right, over the page you were on. Tap next to it and it slides away','The version page shows Kite’s own number first'],
              Fixed: [
                'Android: the site card has round corners at the bottom too',
                'Android tablets: the floating pages have exactly the same corners as the page behind them',
                'The glass bar on phones shows the page through it right after loading',
                'About Kite in Settings shows the kite instead of Chromium’s logo','The page that shows up when a site crashes is dark at night'],
            },
          },
          {
            date: '2026-12-24',
            changes: {
              Changed: [
                'The Android app no longer shows Chromium’s own tips, offers and help bubbles',
                'Android: Update Kite only shows in the menu when there is an update.',
                'Android: thinner search, history, globe and arrow icons, darker hint text, and no strip behind the status bar on the home page.',
                'Android: history, bookmarks, downloads and the settings behind Kite’s own page have the sky behind the title, rounded groups and a back arrow instead of an X.',
                'Dialogs dim the page in Kite’s soft midnight blue instead of grey, and the memory line on tab cards has the same colours as the card.',
                'On tablets, pages sit in a rounded card on the sky and arrive softly when you switch tabs.',
                'Android: the greeting on the home page stands on two lines, and every shortcut shows the first letter of its name',
                'Android: the address bar is taller, shows a lock, only the name of the site, the number of blocked trackers and a flat row of dots for the menu',
                'Android: Kite’s own letters are used everywhere in the app, not only in the menu',
                'Android: the address bar is now real frosted glass that floats over the page, and the page shows through behind it down to the bottom of the screen',
                'Pop-ups close as softly as they open.','Menus, cards and pop-ups are real frosted glass now, with the same blur, sheen and edge as the design. The main menu is glass too, and text on glass stays sharp.'],
              Fixed: [
                'The translate window shows Kite’s own icon',
                'The sky on Kite’s own pages now reaches up behind the clock on phones, also in the dark',
                'Android tablets: opening the menu over a page no longer closes Kite on devices with little memory.',
                'Kite’s own pages are really black in the OLED look, without the purple glow at the top.',
                'The welcome page no longer scrolls sideways, and scrollbars are slimmer and quieter.',
                'No more dark flash when the scratchpad closes.',
                'The dark strip at the bottom of long menus is gone.',
                'The sidebar is really black in the OLED look.',
                'The Android app no longer closes itself when you switch between dark and light with a page open.',
                'The Android app uses Kite’s letters everywhere now, also on Android 13 and newer.',
                'Inspect opens again.','On Android, the names under the menu’s top buttons are centred, Containers has its own icon and the home page’s sky reaches the bottom edge.'],
            },
          },
          {
            date: '2026-12-23',
            changes: {
              Fixed: [
                'On Android, the app icon shows the kite. It was an empty blue circle on some phones.',
                'Questions from websites and warnings are clear and bright now, instead of turning grey over a dimmed page.','Kite’s light pages and cards no longer have a beige smudge in the top corner.'],
              Changed: [
                'On Android, a crashed page shows a small cloud, tabs say kite:// and About names the right authors.',
                'The search suggestion you point at is highlighted in Kite’s blue instead of grey.',
                'The page you see when a tab crashes now shows a calm cloud instead of a broken folder.',
                'On Android, every text now says private instead of a mix of private and Incognito.',
                'The container label beside the address bar now has an icon and a soft tint of the container’s colour.',
                'Tooltips are now rounded and roomier, like the rest of Kite, instead of square with a black outline.',
                'On Android phones, searching your tabs is now a button at the top instead of a box above them.',
                'On Android, the tabs screen now has Kite’s look: a big title that counts your tabs, previews with the name underneath, a blue ring around the open tab, and a glass bar with Close all, New tab and Done.',
                'The Android app says Kite everywhere it still said Chrome, and its tabs show the kite instead of Chromium’s logo.','The bars on Android now have real frosted glass, and the address bar has its own design when you keep it at the top.'],
            },
          },
          {
            date: '2026-12-22',
            changes: {
              Changed: [
                'The What’s new page is redesigned: a sky with the flying kite, cards for the best new things with a button to try them, and every change by day with search and filters. Changes for phones no longer show on a computer.',
                'The version page (kite://version) shows Kite’s own logo and name instead of Chromium’s.',
                'The Android app’s light and dark surfaces use Kite’s own colours on every phone.',
                'In the Android app, the space for private tabs has Kite’s night colours instead of grey, and it stays separate from your normal tabs.',
                'Android: messages and notices are rounder, like the rest of Kite.',
                'Android: private tabs have Kite’s night sky, with the same explanation as before.',
                'Web pages have straight corners again. The small space around the page stays.',
                'The cards for installing an app, opening another program and seeing that a Kite page is secure have been redrawn.',
                'The messages that slide in at the top or bottom of the window look like the ones in the preview.',
                'Inspect uses Kite’s colours, fonts and rounded tabs, in light and dark.',
                'OLED mode has deeper blacks, clearer edges and its own calm night skies on the home page.',
                'The password manager, history, bookmarks, downloads and other built-in pages use Kite’s design, in light, dark and OLED.',
                'Right-click menus, drop-downs, dialogs and pop-up cards share one frosted glass look and open with a soft blur. Computers with transparency turned off get solid cards.','The main menu looks like the preview: soft glass, icons, a heading for your workspace and a quick VPN switch.'],
              Fixed: [
                'Translating a page shows Kite’s own icon. Until now the button and the message used Google Translate’s logo.',
                'Warnings and tables on kite:// pages are readable in light and dark mode.',
                'Kite’s own settings pages show kite:// in the address bar.','The screenshot tool covers the whole page again, and the area you mark is the area you get.'],
              Added: [
                'Every kite:// page has Kite’s design now, including the ones for developers, and the list of pages shows kite:// addresses.',
                'Error pages have Kite’s look, in the browser and in the Android app.',
                'Android: a pure black dark theme for OLED screens, in Settings, Theme.','Android: the address bar and its buttons sit in one rounded floating bar at the bottom of the screen.'],
            },
          },
          {
            date: '2026-12-21',
            changes: {
              Fixed: ['On newer Android phones, wallpaper colours no longer replace Kite’s own colours.'],
              Changed: [
                'The Android app is being redesigned. The menu is now a card that slides up from the bottom with big buttons, the app uses Kite’s own font, and cards and windows have rounder corners. It has not run on a phone yet.',
                'The kite on error pages sways in the wind, like in the preview, unless you prefer less motion.',
                'Kite’s logo replaces Chromium’s in the places that still showed it.','Cards, menus and the bookmarks bar in the real browser use Kite’s sky colours in light and dark, all checked for contrast.'],
            },
          },
          {
            date: '2026-12-18',
            changes: {
              Fixed: [
                'The page now has the same 8px of space above it as on its sides and below.','Chromium’s own pages, like Passwords and the address bar suggestions, now really use the Kite font instead of falling back to the old one.'],
            },
          },
          {
            date: '2026-12-17',
            changes: {
              Changed: ['The browser window now looks like Kite all the way: our own icons, sky colours, a bigger address bar and no leftover title bar on Linux.'],
              Fixed: ['The built-in settings show the Kite logo instead of Chromium’s.'],
              Added: [
                'Kite’s own font is used for tabs, the address bar and menus in the window, not just on Kite’s pages.',
                'In the real browser the page now sits in a rounded frame, and the tab bar and toolbar share one calm colour with a bright address bar.','Kite’s pages and the address bar show the kite instead of a plain globe.'],
            },
          },
          {
            date: '2026-12-16',
            changes: {
              Fixed: ['Letters such as g and p are no longer cut off in the preview’s address bar.'],
              Changed: [
                'Scrollbars are slim, rounded and match your accent colour, in the browser and on the website.','The browser window is now one soft sky, with the page floating on it as a rounded card.'],
              Added: [
                'Tablets: tabs sit in a sidebar by default.',
                'Android: a new home page with a live sky, a greeting and the flying kite, and the address bar at the bottom there too. Swipe it sideways to change tabs or pull it up to see them all. Not in a finished build yet.',
                'Kite’s real website opens inside the browser preview, with working links, back and forward.','Kite’s own pages for when something goes wrong: no connection, an address that leads nowhere, a slow or refusing site, an unsafe certificate, a blocked page or a crashed tab. Chromium’s built-in error page gets Kite’s sky and kite.'],
            },
          },
          {
            date: '2026-12-11',
            changes: {
              Fixed: ['Menus and panels opened from the toolbar are real frosted glass again: the toolbar’s own blur had stopped them from blurring the page behind. The glass is also clearer and stronger, with a soft light edge along the top.'],
              Added: [
                'Kite for Android takes on Kite’s colours across the whole app: its blues, navy-tinted greys and soft rose accents replace Chromium’s default palette in day and night themes. The address bar sits at the bottom by default, within thumb reach, and can still be moved to the top in settings.','Kite’s day and twilight colours now paint the browser itself: window frame, tabs, toolbar, address bar and menus. Choosing another accent colour in Kite’s settings recolours the browser too, and a theme you install yourself still takes over.'],
              Changed: [
                'Menus, panels, pop-ups, dialogs and notices now zoom in through a blur when they open, and the toolbar menus, the tab right-click menu and the website’s mobile menu zoom back out through a blur when they close.',
                'The Downloads and What’s new pages now use the same frosted-glass cards and blur-in motion as the rest of Kite.','Chromium’s own pages inside Kite (settings, history, downloads, extensions, flags and the rest) use Kite’s font and Kite’s rounder cards with softer shadows.'],
            },
          },
          {
            date: '2026-12-09',
            changes: {
              Added: [
                'Design system with Day, Twilight and High-contrast themes, type, spacing, shadows, glass and motion settings.',
                'Automatic contrast checks that keep text readable in every theme.',
                '56 original icons on a 24px grid.',
                'The kite mark in colour, dark and single-colour versions.',
                'App icons for Stable, Beta and Nightly, each with its own sky, for Windows, macOS and Linux.',
                'A transparent kite icon for the Windows taskbar.',
              ],
              Changed: [
                'The app icon is now a minimal sky with a larger, centred kite.',
                'Filled buttons and switches use a slightly deeper blue so the text on them is easier to read.',
              ],
            },
          },
        ],
      },
      {
        id: 'builds',
        title: 'Builds and source code',
        summary: 'How Kite is built for Windows, macOS, Linux and Android, the Beta and Nightly channels, and the source code.',
        icon: 'tools',
        days: [
          {
            date: '2026-12-31',
            changes: {
              Fixed: ['Continuing a finished Android build also brings in Kite’s newest services, not only its pages and looks'],
            },
          },
          {
            date: '2026-12-30',
            changes: {
              Changed: ['The test on Intel Macs opens the disk image again if it fails and says where it stopped'],
              Fixed: [
                'The last Android build takes over an edit that was improved after the big build had started',
                'A Linux build that goes on from an earlier one keeps its compiler',
                'On Android, the bar on the home page could keep a white strip behind it after the first start',
                'The welcome screen on Android no longer has black bars above and below',
                'On Android, opening a page from Settings, VPN or Containers could close the app','Test results lose every key and token before they go online. One of them contained a key of Google’s own video software, which is inside every Android phone'],
              Security: ['Updated the tools that build the website and the icons, because nine known problems were found in them. Kite itself wasn’t affected'],
            },
          },
          {
            date: '2026-12-25',
            changes: {
              Added: [
                'A daily check that tells us when a new engine version with security fixes is out','Every round of checks now records who Kite talks to by itself. On Linux that is only getkite.pages.dev, for its own updates'],
              Fixed: [
                'Windows setup: Repair waits for files that are still in use instead of giving up',
                'Android tablets: websites could stay empty after a start, in a new tab or after turning the tablet','Kite for Android tells websites its real, current engine version; until now they were told version 1, which many sites refuse'],
            },
          },
          {
            date: '2026-12-24',
            changes: {
              Changed: [
                'Settings on phones matches the design, and you choose the theme, the daily photo and the address bar’s place right there.',
                'The old test builds from December 18 are no longer on the public releases page.','Every test build is filmed, so animations get checked too.'],
              Fixed: [
                'Mac: Kite starts and pages open. Apple’s hardened runtime only works with a paid certificate, so Kite is signed without it. The sandbox around every page stays on.',
                'Android builds that carry on from an older one now get the newest version of Kite’s own pages too.',
                'One wrong line stopped the new Android app from being built.',
                'The Mac app starts again. macOS refused to load Kite’s own parts, because the signature asked for an Apple team number that a free signature does not have.',
                'The Windows build no longer stops on an empty file when it is picked up again.','On Linux, Kite now shows its own icon in the dock and taskbar, and choosing it as the default browser picks Kite. Its window still used Chromium’s name.'],
            },
          },
          {
            date: '2026-12-23',
            changes: {
              Fixed: [
                'The Android tabs screen compiles again, and a change that was skipped by mistake can no longer slip through.',
                'The Android build no longer stops when two texts become the same after renaming.',
                'The Android build no longer stops at the rounded page corners on tablets, and its check now covers that part.',
                'The profile icon in the toolbar used a curve the engine cannot draw, which stopped the Linux builds. It looks the same and compiles now.',
                'The “Update Kite” row in the Android menu has its own name now, so the app compiles again.','The Android app compiles again with password saving and the new translate icon.'],
              Added: [
                'A new check installs the Android app on a virtual phone, opens it and takes pictures.',
                'Kite for Android is built and signed for the first time. The version for Chromebooks is building now.',
                'The first finished Kite 1.0.0 is built: Linux on Arm. It is being tested now.',
                'A build that GitHub stops halfway can start again from the part that stopped.','Updates on Android. When a new version is out, “Update Kite” appears in the menu. Kite downloads it, checks that it is really from Kite and hands it to Android to install.'],
              Security: ['Only we can start Kite’s builds and checks on GitHub. Before, a pull request from anyone could start one.'],
              Changed: [
                'The new Linux build for Arm passes all browser checks, with the container label and the restore bar fixed.',
                'The first finished Linux build passed 45 of 50 browser checks. The other five were mistakes in the checks, and they are fixed too.',
                'GitHub now watches the builds around the clock and starts one again when its machine disappears.',
                'A build that stops on an error keeps what it already compiled, so a small fix no longer means starting over.',
                'Builds and checks on GitHub have shorter, plainer names.',
                'The next release is the finished Kite, version 1.0.0, instead of a Beta. Builds and downloads are now simply called Kite.','Nightly builds are now kept as drafts, so nothing untested can be downloaded by accident.'],
            },
          },
          {
            date: '2026-12-22',
            changes: {
              Security: ['Kite moves to Chromium 159.0.8154.112 on every system, with nearly a thousand fixes since the last version. macOS catches up from version 158.'],
              Added: [
                'The Windows installer test now also repairs, moves and uninstalls Kite. 9 of 11 checks passed. Moving Kite to another folder failed, and we’ll test it again with the next builds.',
                'The latest finished Linux build passed 48 of 50 checks in a real window, including the cards, downloads, import and the password lock. Links inside container tabs still failed. Page translation failed only because our test kept the page in a hidden tab; with the page in front, it works.',
                'The checksum list of every release gets a signature made with Kite’s own key, and Android apps get Kite’s own Android signature.','When Kite is already installed, the Windows installer lets you update it, repair it, move it to another folder or uninstall it.'],
              Fixed: [
                'The page that lists all of Kite’s addresses stopped the desktop and Android builds. It now passes Chromium’s own checks for its pages, and every version is being built again.',
                'The Linux version for Arm processors no longer runs out of space while it’s being built.',
                'The Windows installer closes Kite before it updates it and brings your tabs back afterwards, so an open Kite no longer stops the update.',
                'The Android app’s new tracker count was listed in the wrong part of the build',
                'The Mac builds stopped on the weekly blocked count, because Mac uses a slightly older engine; the count now works on both','Clear leftover Finder flags from every file in the Mac app before it is signed, so macOS accepts the app after you copy it.'],
              Changed: [
                'The README covers everything Kite does now, what it connects to by itself, what still fails our checks, and the Android app.',
                'The Windows installer has its own icon: an open package with the kite coming out.',
                'Updates on Windows also work when Kite is installed in a folder you chose.',
                'The Android build now makes Kite’s own pages first, so the phone app can show the same pages as the computer version.',
                'A Mac build that reuses an earlier one now lists every error at once instead of stopping at the first','All six desktop versions are being built again with the new cards, the browser import and the new installers'],
            },
          },
          {
            date: '2026-12-21',
            changes: {
              Fixed: ['The new cards and the browser import compile again: one Chromium function had a different name, and one header was missing', 'The Windows MSI packages failed because an unpacking tool was missing on the build machine.'],
              Changed: ['The Windows MSI opens a proper installer with Kite’s artwork and lets you choose the folder.'],
              Added: [
                'The installers are tested on real Windows and Mac machines: a script presses Install, opens Kite and takes pictures.',
                'The Mac disk image has a drawn background that shows where to drag Kite.','Windows has a new installer: one window with a flying kite, one button and a progress bar, in light and dark. It checks the download is complete before it installs, works with the keyboard and screen readers, and stays quiet during updates.'],
            },
          },
          {
            date: '2026-12-18',
            changes: {
              Fixed: ['Android builds compile Safe Browsing’s on-device database again; a patch had left one setting behind.'],
              Changed: [
                'Vane is testing Kite and building it for Windows, macOS, Linux and Android.',
                'The Windows x64 build is rebuilt with the fix for the crash on start.',
                'Android leaves out three ungoogled-chromium patches that assume Safe Browsing is never built, and keeps their two privacy effects by itself: no Google sign-in and no Live Caption downloads.',
                'Reusing an earlier Linux build keeps only the source files that changed, so the smaller Arm build machines no longer run out of disk.','The Linux test now records why the Kite panel or translation didn’t start.'],
            },
          },
          {
            date: '2026-12-17',
            changes: {
              Changed: [
                'New builds reuse what earlier builds already compiled and only redo what changed. Windows builds also use the whole machine now.',
                'The README explains what Kite does, what it can’t do, how it’s put together and how to help.',
                'Nightly builds skip a night while a Beta is being built, so the Beta gets the free build machines.',
                'Each processor type, such as Apple silicon, can be built again on its own without stopping the others.',
                'Finished builds are kept for two weeks, so one processor type can be built again without losing the other.','The desktop builds restarted with everything written so far: the VPN, sync, the extension store, YouTube blocking and the fixes from the first real build.'],
              Fixed: [
                'The Android version stopped on a leftover part of Google’s download scanner. That’s fixed, and a stopped build can now carry on where it was.',
                'When a build fails, its report starts with the actual error instead of the last files it compiled.',
                'The Linux build for ARM computers finds the Go tool its graphics code needs. It stopped early because the tool was only set up for Intel and AMD machines.',
                'The Mac builds use a copy of Go that is in the same place on every build machine.',
                'The Linux build for ARM computers no longer stops at a test of one of its build tools that fails there by mistake.',
                'Linux builds try again when GitHub loses a file between two steps.',
                'The Mac builds have the tools they need to build the VPN and sync programs.',
                'The Windows build no longer stops when it adds Kite’s VPN and sync programs to the installer.','Publishing a finished build no longer stops when the code has moved on in the meantime.'],
              Added: [
                'The finished Linux version passed our checks: ad blocking, hidden ad boxes, fingerprinting protection and clean links all work.',
                'Every finished Linux build is now also checked by importing from made-up Chrome, Edge and Brave profiles.',
                'Finished builds are started on a virtual screen and clicked through automatically, with pictures.',
                'The first complete Kite was built: the Linux version installs on Debian, Ubuntu, Fedora and openSUSE, and as a Flatpak.','Shield’s page rules have their own tests that run after every change.'],
            },
          },
          {
            date: '2026-12-16',
            changes: {
              Added: [
                'A quick check compiles Kite’s own Android code after every change, so mistakes show up in hours instead of a day.',
                'Sync is tested with several pretend devices on Windows and Linux after every change.',
                'The VPN is tested against a pretend Mullvad server on Windows and Linux after every change.','A quick check that compiles only Kite’s own files, so mistakes show up long before a full build.'],
              Changed: [
                'The desktop builds restarted with Shield, workspaces, site identity and the tab zoom, after Kite’s own code passed the compile check.','Linux builds compile Kite’s own files first and list every error at once, so a mistake shows early instead of hours in. Builds that lose their GitHub machine restart the lost parts by themselves.'],
              Fixed: [
                'The Linux build for ARM computers was downloading tools for normal PCs. It now gets the ARM ones.',
                'The Android build stopped on two lines about search suggestions. Both are fixed and the build started again.',
                'Android builds carry on into the next part when a part’s time is up. The script mistook the time limit for a crash.','Kite’s colours and settings code now use headers that exist in Chromium 159, which is what stopped the Linux, Windows and macOS builds.'],
            },
          },
          {
            date: '2026-12-11',
            changes: {
              Fixed: [
                'Android builds compile three files at a time with extra swap space, so the free build machines no longer run out of memory partway through.',
                'Kite’s card style for Chromium’s pages is matched by value, whatever the line endings, and can no longer stop a build if Chromium changes those values.',
                'Windows builds now put together Kite’s own pages before the build machine copies its workspace, so the Kite pages are there when the browser is branded.',
                'Kite’s rounder card style for Chromium’s built-in pages now changes Chromium’s own values in place, so it passes Chromium’s stylesheet checks during the build.',
                'Windows build parts now stop compiling at a deadline set from when the part started, so unpacking and saving the build always fit inside GitHub’s six-hour limit.',
                'The Android themed (one-colour) icon is drawn as a vector inside Chromium’s own icon file, so Android builds no longer trip over an extra image file, and failed Android builds now report their first errors.','Linux Arm64 builds get past two problems in the upstream build scripts: the build container now has the lld linker that Arm needs, and a missing bracket in the upstream Arm64 patch for the Rust toolchain is repaired before building.'],
            },
          },
          {
            date: '2026-12-10',
            changes: {
              Added: [
                'An automatic Linux build for Kite Beta on GitHub’s free build machines. It builds the engine in five-hour parts, names it Kite Beta with its own icon and profile folder, and packages an AppImage and a tarball.',
                'Automatic builds for Windows (x64 and Arm64: installer and portable zip) and macOS (Apple silicon and Intel: disk image). Each is named Kite Beta or Kite Nightly with its own icon, profile folder, Start menu entry and file associations, so it installs next to other browsers.',
                'Kite Nightly: an automatic build from the newest code every night there are new changes, with its own icon and profile folder and a rolling pre-release for each platform.',
                'Every build’s files get SHA-256 checksums per platform and build attestations. Beta builds are saved as a draft pre-release for review.',
                'A web prototype of the Kite window (npm run prototype) to try tabs, the new tab page, settings, downloads, extensions and the VPN panel before the installers are ready. Websites open as sample pages with a link to the real site.',
                'Linux packages for Debian and Ubuntu (.deb), Fedora and openSUSE (.rpm) and Flatpak, made from the same build, and each one is installed on those systems during the build to check that it starts.',
                'Linux builds for Arm64 (Raspberry Pi 4 and 5, Arm laptops and Asahi Macs) on GitHub’s free Arm machines.',
                'An MSI package for Windows x64 and Arm64, for IT teams and silent installs.',
                'The first build pipeline for Kite on Android phones and tablets (Arm64, plus x86_64 for Chromebooks), with the ungoogled-chromium patches and Kite’s name and icons. APKs are only published once Kite’s own signing key is set up.',
              ],
              Changed: [
                'More frosted glass, like iOS: menus, the Shield, VPN and downloads panels, the tab menu, notices and messages are see-through and blur what is behind them, and they open out of a soft blur.',
                'The project page on GitHub opens with a new banner: the kite flying in Kite’s blue-to-pink sky.',
                'Linux downloads and installs are much smaller: the browser is stripped of its debugging symbol table (the main program shrinks from about 520 MB), and the AppImage, .deb, .rpm and tarball use stronger compression.',
                'Kite’s source code is now on GitHub, with the kite logo on the project page.',
                'Windows uses the transparent kite for the taskbar and the full tile for the Start menu. macOS builds are ad-hoc signed instead of using a paid Apple certificate, so the first launch needs Open Anyway.',
                'Kite Beta builds when its version number changes; day-to-day changes go to Nightly first.',
              ],
              Fixed: [
                'The browser now says Kite Beta (or Kite, or Kite Nightly) everywhere Chromium used to say Chromium: window titles, menus, About and settings, in every language, with all translations kept.','Kite’s own pages now load Kite’s fonts (Plus Jakarta Sans, Instrument Serif and Geist Mono) instead of falling back to your system font, and every icon sits exactly in the middle of its space instead of 2 pixels low.'],
            },
          },
          {
            date: '2026-12-09',
            changes: {
              Security: ['Secret scanning blocks account numbers, private keys and access tokens from ever entering the source code.'],
            },
          },
        ],
      },
      {
        id: 'website',
        title: 'Website',
        summary: 'The download page, docs, changelog and the rest of this site.',
        icon: 'globe',
        days: [
          {
            date: '2026-12-31',
            changes: {
              Added: ['WebRTC leak protection on the feature list and the status page'],
            },
          },
          {
            date: '2026-12-30',
            changes: {
              Changed: [
                'Soft shadows on the website are grey instead of blue','A calmer website without glowing colours, halos and shine'],
            },
          },
          {
            date: '2026-12-25',
            changes: {
              Changed: ['The status page shows what tonight’s checks on Windows, macOS, Linux and Android proved'],
              Fixed: ['The key for checking downloads can be downloaded from the guide'],
            },
          },
          {
            date: '2026-12-24',
            changes: {
              Added: ['Learn more on the site card opens Kite’s own help page'],
            },
          },
          {
            date: '2026-12-23',
            changes: {
              Fixed: [
                'The glow behind “Keep up with us!” is now a soft sunset across the whole page. It used to look like a dark hole.','The Help menu was cut off at the bottom. It now grows to fit all its links, and the Christmas lights hang over the open menus instead of behind them.'],
              Added: ['At Christmas the website dresses up: snow, lights under the menu bar, a Santa hat on the kite, snowy hills and northern lights. The retro cursor joins in with a candy cane arrow, a red mitten and a trail of snowflakes. It starts on 25 December and goes away by itself after the 26th.'],
            },
          },
          {
            date: '2026-12-22',
            changes: {
              Added: ['A code signing policy says what’s signed, by whom, and what isn’t signed yet. The verification guide shows how to check Kite’s signature.'],
              Changed: [
                'Privacy, security, about and the help pages now line their text up under the title and use the full width of the page. The light theme’s header has the same glow as the dark one.',
                'The features page lists hiding parts of a page, screenshots, profiles, languages, daily photos and older copies of lost pages.',
                '“What works today” now marks things that failed one of our checks and says what went wrong. It includes the results of 22 December.',
                'Links to the website have a new preview in chats and on social media: a picture of Kite’s real window, a clearer title and a light blue edge.','The download page no longer shows a picture of the Windows installer.'],
            },
          },
          {
            date: '2026-12-21',
            changes: {
              Added: [
                'The docs have a page with error codes for web pages, certificates, crashes, downloads, the installers, updates, the VPN and sync. It says what each code means and what to do, and you can search it.','The download page shows the Windows installer, and the features page covers importing, the new cards and downloads.'],
            },
          },
          {
            date: '2026-12-17',
            changes: {
              Fixed: [
                'On phones, the menu bar sits in the middle again.',
                'The source page shows its buttons for downloading the code and browsing the files again.',
                'The file list on the source code page lines up, long names end in dots, and searching hides folders without a match.',
                'Changing pages no longer flashes dark at the edges. The shrinking and blurring effect is gone, and pages switch at once.',
                'The website no longer turns light when you open another page while your computer is in dark mode.','The light and dark switch works every time after moving between pages, and sits next to the menu on phones.'],
              Changed: [
                'The dark and OLED themes have colours of their own: a dusk from blue to violet, gold fading into rose, and glows that rise out of the black.',
                'The kite flies a real loop: it peels off, dives, speeds up and climbs back, with its tail swinging behind and the string following.',
                'The home page opens with a big headline on the left and the kite on the right, over the same soft moving clouds as before.',
                'Links to GitHub show the GitHub logo.',
                'The features, help and about pages read like pages now, with big headings and lists instead of rows of identical boxes. The about page says in plain words why we make Kite.',
                'The home page has a new design: a shop receipt that lists who a news page talks to, name tags that show how Kite changes your fingerprint, a real picture of the new tab page with notes on it, and an honest count of what’s done.',
                'The preview on the website is smaller now: it shows Kite’s real new tab page with four skies to pick from, and no settings.',
                'The menus have room for six entries each, with the demo, the guide and the list of what works in them.',
                'Copying a file on the source code page shows a tick and says it was copied.',
                'Twenty-three more languages are being translated on GitHub’s free machines with an open translation model.',
                'The phone menu is grouped and easier to tap.',
                'Switching between light and dark now spreads out from the button.',
                'A new top bar: the highlight glides between links, Product and Help open into panels, and a small kite flies along the bar as you scroll.','Tidier spacing on phones: smaller gaps, even edges and neater cards.'],
              Added: [
                'The website is now also in Spanish.',
                'The website is now also in Dutch.',
                'The website is now also in French, Italian, Polish and Brazilian Portuguese.',
                'Headings blow in letter by letter or word by word, the big ones bend away from your mouse, name tags can be thrown around, the notes on the picture draw themselves, and the sections open up as you scroll. If your system asks for less motion, all of it stays still.',
                'Pages zoom out and blur into the next one when you move through the website, the way tabs do in Kite.',
                'Thirteen more languages are on the list, including Arabic, Hebrew, Persian and Urdu, which are read from right to left. That makes 53 with English. The website comes first, Kite’s own pages later.',
                'Translated pages say that a program translated them, with a link for reporting mistakes.',
                'Fifteen more languages are being translated: European Portuguese, Traditional Chinese, Thai, Bulgarian, Croatian, Slovak, Slovenian, Serbian, Lithuanian, Latvian, Estonian, Catalan, Bengali, Tamil and Filipino. Together with the ones already in progress that makes 40 with English.',
                'Links to Kite’s code on GitHub at the bottom of every page, on the source page and on the about page.',
                'A guide for moving to Kite from another browser, including how to bring your passwords with a file.',
                'A page called “What works today” that says for Linux, Windows, macOS and Android what has been checked in a finished build, what hasn’t been tested yet and what is only planned.',
                'Try Kite on the website: its real new tab page and settings run right on the page, in English and German. Pick a sky or a theme and watch it change. Nothing you do there is sent or kept.',
                'The website is available in German, checked text by text. The language menu is at the very bottom of every page.',
                'A language menu at the very bottom of every page, ready for about 20 languages. Visitors get their own language automatically, and nothing is sent to a translation service while you browse.',
                'An OLED mode with a true black background, next to Light, Dark and Automatic in the new theme menu.',
                'A comparison page: Kite next to Chrome, Edge, Firefox, Safari and Brave, with a slider you can drag, and the places where the others are ahead.','A list of common questions on the home page, with more on the FAQ page.'],
            },
          },
          {
            date: '2026-12-16',
            changes: {
              Security: ['The step that publishes the website is locked to one exact version, so nobody can swap it to reach our Cloudflare key.'],
              Fixed: [
                'One small font file was blocked by the website’s own safety rules.',
                'On short pages the footer reaches the bottom of the window, with no empty strip below it or down the right side.','The retro cursor now shows on every button and link. The normal hand used to appear on button-style links.'],
              Changed: [
                'Nightly builds stay off the website until the first Kite release is out.',
                'The string of the kite on the home page fades softly into the sky instead of stopping in a point.',
                'Pages zoom with straight edges when you move around the website, so they line up with the window. Rounded zooms stay in the browser.',
                'The website only promises what Kite really does, and lists what’s still being built in its own section.',
                'The VPN page says what the VPN does today and that it isn’t in a build yet.',
                'A new Vane logo at the bottom of every page.','The website moves to getkite.pages.dev, and the home page says plainly which parts aren’t in the test builds yet.'],
              Added: [
                'The website is online at getkite.pages.dev.',
                'Download buttons link straight to the file for the version you pick, so the download starts right away. They update by themselves when a release is published.',
                '“Keep up with us!” with Kite’s X account, and “Made by Vane Labs with ♥” at the bottom of every page.','A pixel-art cursor with a trail, a waving hand over links and a little burst when you click. Turn it off in the footer. It stays off if your system asks for less motion.'],
            },
          },
          {
            date: '2026-12-11',
            changes: {
              Changed: ['Moving between pages on the website now uses the same sink-and-grow blur as switching tabs, and the kite in the menu bar drifts gently. Both stop when your system asks for less motion.'],
            },
          },
          {
            date: '2026-12-10',
            changes: {
              Changed: [
                'The site rebuilds and goes live on every change, at its own getkite address on Cloudflare’s free hosting, once the Cloudflare account is connected.',
                'Frosted glass everywhere on the site, and sections, cards and headings now float in out of a soft blur one after another as you scroll. With reduced motion turned on they simply fade in.',
                'The changelog is grouped into categories, so changes to the same part of Kite are listed together.',
                'Each version in the changelog folds open and shut with the arrow next to it, and so does each category. The newest version always opens by itself.',
                'The download page has an Android section and an install guide for Android, and says plainly which devices Kite can’t run on and why.',
                'The download page has its own section for Windows, macOS and Linux, with each installer on its own row and a button per processor type. Your system’s section comes first, and quick links jump between sections.',
                'The download cards on the home page lead to their platform’s section on the download page.',
                'The download page and FAQ explain Kite, Kite Beta and Kite Nightly, and show the latest Nightly once one has finished.',
                'The first release will be Kite Beta. The download page says so and explains what Beta means; Kite itself follows once Beta’s bugs are fixed.',
              ],
              Fixed: [
                'The website build no longer fails when no site address is configured.',
                'The Linux install guide uses the real file names, and no longer says the AppImage updates itself, because it doesn’t yet.',
                'Linux packaging no longer depends on a GitHub lookup that can be rate-limited; it uses a pinned, checksum-checked appimagetool instead.',
              ],
            },
          },
          {
            date: '2026-12-09',
            changes: {
              Added: [
                'Home page with a live sky, a tracker-blocking demo and a fingerprint demo; download page that recognises your system; features, privacy, VPN, docs, security, press kit and about pages.',
                'Install guides for Windows, macOS and Linux, a download verification guide, build instructions and an FAQ.',
                'Source code page with the full source as a .tar.gz, its SHA-256, and a browser for every file.',
              ],
              Changed: [
                'The changelog shows the date of every change.',
                'The “Download Kite” button on the home page no longer follows your mouse.',
              ],
              Fixed: [
                'Page content on the changelog, docs and other text pages now lines up with the page title.',
                'The mobile menu no longer appears on wide screens.',
              ],
            },
          },
        ],
      },
    ],
  },
];
