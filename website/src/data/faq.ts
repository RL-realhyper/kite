export interface Question { q: string; a: string }

export const mainQuestions: Question[] = [
  { q: 'Is Kite safe to use?', a: 'Kite is built on Chromium and keeps all of its security protections switched on. It’s new and still being built, so keep another browser around for anything important until the first full release.' },
  { q: 'How do I download and install Kite?', a: 'There’s nothing to download yet. When the first release is ready, the <a href="/download/">download page</a> will link to it, and the <a href="/docs/">docs</a> explain each system step by step.' },
  { q: 'Is Kite free?', a: 'Yes. Kite is free, and there are no ads, accounts or paid extras in it. The only thing you might pay for is your own Mullvad account if you want to use the VPN, and you pay Mullvad directly.' },
  { q: 'Does Kite have a VPN?', a: 'It’s written, but it isn’t in a build you can download yet. It works with your own Mullvad account and covers everything Kite loads, not your other apps. <a href="/vpn/">More about the VPN</a>.' },
  { q: 'Does Kite block YouTube ads?', a: 'Yes, that’s the plan. It’s written and it worked in our tests on the real site, but it isn’t in a build you can download yet. YouTube changes often, so an ad may slip through now and then until Kite is updated.' },
  { q: 'Which search engine does Kite use?', a: 'DuckDuckGo to start with. It also suggests searches as you type. You can switch to another engine or turn suggestions off in Settings.' },
  { q: 'Does Kite send anything about me anywhere?', a: 'No. There are no usage stats, crash reports or daily pings. <a href="/privacy/">Privacy</a> explains what Kite protects you from and what it can’t.' },
  { q: 'Who makes Kite?', a: 'Vane Labs. Kite is open source under the Mozilla Public License 2.0, so anyone can <a href="/source/">read the code</a>.' },
  { q: 'Does Kite work on phones and tablets?', a: 'An Android version is being built. There won’t be one for iPhone or iPad, because Apple’s rules don’t leave a free way to bring Kite there.' },
];

export const helpQuestions: Question[] = [
  { q: 'Kite, Kite Beta or Kite Nightly?', a: '<strong>Kite</strong> is the finished release for everyday browsing. <strong>Kite Beta</strong> gets each release first so bugs can be found before it reaches everyone. <strong>Kite Nightly</strong> is built automatically from the newest code on any night with changes, and it stays a draft for now while we try it ourselves. All three install side by side with their own icon and profile.' },
  { q: 'What do I do when a site looks broken?', a: 'Open the menu, choose <strong>Shield and site identity</strong>, and add the site under <strong>Sites Shield leaves alone</strong>. Then reload the page. Kite relaxes protection for that site only.' },
  { q: 'Can I use Chrome extensions?', a: 'Kite is built on Chromium, so it runs the same kind of extensions. Installing them straight from the Chrome Web Store is written and goes into an upcoming test build. Kite also keeps support for older Manifest V2 extensions, which Chrome dropped. Google removed those from its store, so you add them from a file. Android can’t run extensions yet.' },
  { q: 'Can I sync my devices?', a: 'Sync is written, but it isn’t in a build you can download yet. It needs no account: your devices pair with a private 12-word code and share bookmarks, settings and open tabs. Everything is encrypted with AES-256 before it leaves a device. Passwords and history aren’t part of it yet.' },
  { q: 'What if the VPN won’t connect?', a: 'The VPN isn’t in a build you can download yet. Once it is, check that your Mullvad account still has time left, then try another location or choose “Over TCP” on the VPN page.' },
];
