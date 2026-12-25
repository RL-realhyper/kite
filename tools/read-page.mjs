export const OWN_PAGES = ['settings', 'shield', 'vpn', 'sync', 'workspaces', 'containers', 'whats-new', 'welcome'].map((name) => `chrome://kite/${name}`);
export const APP_PAGES = ['settings', 'passwords', 'vpn', 'sync', 'workspaces', 'containers', 'whats-new'].map((name) => `chrome://kite/${name}`);
export const CATEGORIES = ['start', 'profiles', 'appearance', 'newtab', 'tabs', 'shield', 'privacy', 'passwords', 'vpn', 'sync', 'search', 'extensions', 'languages', 'downloads', 'performance', 'system', 'about'].map((name) => `chrome://kite/settings#${name}`);

export const READ_PAGE = `(() => {
  const texts = [];
  const outside = [];
  const walk = (root) => {
    for (const element of root.querySelectorAll('*')) {
      if (element.shadowRoot) walk(element.shadowRoot);
      if (/^(SCRIPT|STYLE)$/.test(element.tagName)) continue;
      const words = [...element.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent.trim()).filter(Boolean);
      if (!words.length) continue;
      texts.push(...words);
      const box = element.getBoundingClientRect();
      const cutRight = box.right > innerWidth + 1 && box.left < innerWidth;
      const cutLeft = box.left < -1 && box.right > 0;
      if (box.width && (cutRight || cutLeft) && getComputedStyle(element).visibility !== 'hidden') outside.push(words[0].slice(0, 40));
    }
  };
  walk(document);
  return { title: document.title, text: texts.join(' ').slice(0, 5000), outside: outside.slice(0, 5), wide: document.documentElement.scrollWidth - innerWidth, theme: document.documentElement.dataset.theme ?? '' };
})()`;

export async function lookInside({ urls, go, run, resize, widths, problems, check, picture }) {
  for (const url of urls) {
    problems.length = 0;
    await go(url);
    const name = url.replace(/^chrome:\/\/(kite\/)?/, '');
    const found = [];
    for (const width of widths) {
      await resize(width);
      const seen = await run(READ_PAGE);
      if (!seen?.text) { found.push('the page gave no answer'); break; }
      if (seen.text.length < 60) found.push(`hardly any text: ${seen.text}`);
      const odd = seen.text.match(/.{0,30}(undefined|\[object|NaN).{0,30}/);
      if (odd) found.push(`odd text: ${odd[0]}`);
      if (seen.wide > 1 || seen.outside.length) found.push(`${width || 'full'} wide: ${seen.wide} px too wide, ${seen.outside.join(' · ')}`);
    }
    await resize(0);
    if (problems.length) found.push(`errors: ${problems.slice(0, 3).join(' | ')}`);
    await picture(name.replace(/[#/]/g, '-'));
    check(`Inside ${name}`, !found.length, [...new Set(found)].join(' ; '));
  }
}
