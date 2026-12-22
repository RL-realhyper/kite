((place, hiddenBefore = 0) => {
  const KINDS = { img: 'Picture', picture: 'Picture', svg: 'Drawing', video: 'Video', audio: 'Sound player', iframe: 'Embedded page', a: 'Link', button: 'Button', form: 'Form', input: 'Text box', nav: 'Menu', header: 'Top bar', footer: 'Bottom bar', aside: 'Side box', dialog: 'Pop-up', table: 'Table', p: 'Text', h1: 'Heading', h2: 'Heading', h3: 'Heading', ul: 'List', ol: 'List', li: 'List item' };
  const STYLE = `
    :host { all: initial; position: fixed; inset: 0; width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: none; overflow: hidden; z-index: 2147483647;
      --card: rgba(251, 253, 255, .86); --line: rgba(255, 255, 255, .9); --text: #0e1a33; --soft: #4a5878; --accent: #2f6bff; --quiet: rgba(47, 107, 255, .1); --on: #fff; color-scheme: light; }
    @media (prefers-color-scheme: dark) { :host { --card: rgba(20, 27, 61, .86); --line: rgba(255, 255, 255, .14); --text: #f5f7ff; --soft: #b9c3e4; --accent: #6fb1ff; --quiet: rgba(111, 177, 255, .16); --on: #070b1c; color-scheme: dark; } }
    * { box-sizing: border-box; font-family: 'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif; }
    .cover { position: absolute; inset: 0; cursor: crosshair; }
    .mark { position: absolute; left: 0; top: 0; border: 2px solid var(--accent); border-radius: 10px; background: var(--quiet); box-shadow: 0 0 0 4px var(--quiet), 0 12px 32px rgba(14, 26, 51, .18); pointer-events: none; opacity: 0; transition: opacity .16s, transform .18s cubic-bezier(.2, .8, .2, 1), width .18s cubic-bezier(.2, .8, .2, 1), height .18s cubic-bezier(.2, .8, .2, 1); }
    .mark.on { opacity: 1; }
    .bar { position: absolute; left: 50%; bottom: 28px; width: max-content; max-width: calc(100vw - 32px); transform: translateX(-50%); display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; padding: 14px 14px 14px 18px; border: 1px solid var(--line); border-radius: 22px; background: var(--card); backdrop-filter: blur(28px) saturate(1.5); color: var(--text); box-shadow: 0 18px 50px rgba(14, 26, 51, .28); animation: arrive .32s cubic-bezier(.2, .8, .2, 1); }
    .bar.up { bottom: auto; top: 28px; }
    .words { min-width: 180px; max-width: 320px; }
    .title { font-size: 14px; line-height: 1.35; font-weight: 700; }
    .hint { margin-top: 2px; font-size: 12.5px; line-height: 1.45; color: var(--soft); }
    .group { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    button { height: 36px; padding: 0 14px; border: 0; border-radius: 999px; background: var(--quiet); color: var(--text); font-size: 13px; font-weight: 600; cursor: pointer; transition: transform .14s, filter .14s; }
    button:hover { filter: brightness(1.06); }
    button:active { transform: scale(.96); }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    button:disabled { opacity: .45; cursor: default; }
    button.main { background: var(--accent); color: var(--on); }
    label { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; cursor: pointer; }
    input { width: 16px; height: 16px; margin: 0; accent-color: var(--accent); }
    [hidden] { display: none !important; }
    @media (pointer: coarse) { .bar { bottom: calc(20px + env(safe-area-inset-bottom)); width: calc(100vw - 24px); max-width: 480px; } .words, label { max-width: none; flex: 1 1 100%; } .group { flex: 1; justify-content: flex-end; } button { height: 44px; padding: 0 16px; font-size: 14px; } }
    @keyframes arrive { from { opacity: 0; transform: translate(-50%, 14px) scale(.98); filter: blur(6px); } }
    @media (prefers-reduced-motion: reduce) { *, .bar { animation: none; transition: none; } }
    @media (prefers-reduced-transparency: reduce) { .bar { backdrop-filter: none; } :host { --card: Canvas; } }`;

  globalThis.kitePicker?.close();

  const answers = [];
  const touch = matchMedia('(pointer: coarse)').matches;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const host = document.createElement('kite-picker');
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLE);
  root.adoptedStyleSheets = [sheet];

  const make = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  let open = true;
  let chosen = null;
  let below = [];
  let last = null;
  let fading = [];

  const cover = make('div', { className: 'cover' });
  const mark = make('div', { className: 'mark' });
  const title = make('div', { className: 'title' });
  const hint = make('div', { className: 'hint' });
  const button = (text, act, className = '') => make('button', { type: 'button', textContent: text, className, onclick: (event) => event.isTrusted && act() });
  const more = button('Bigger', () => grow());
  const less = button('Smaller', () => shrink());
  const alike = make('input', { type: 'checkbox', onchange: () => show() });
  const alikeText = make('span');
  const alikeLabel = make('label', {}, alike, alikeText);
  const block = button('Block it', () => hide(), 'main');
  const undo = button('Undo', () => bringBack());
  const showAll = button('', () => bringAllBack());
  const cancel = button('Cancel', () => close());
  const bar = make('div', { className: 'bar', role: 'dialog', ariaLabel: 'Block an element' }, make('div', { className: 'words', ariaLive: 'polite' }, title, hint), alikeLabel, make('div', { className: 'group' }, less, more, undo, showAll, cancel, block));
  root.append(cover, mark, bar);

  const steady = (name) => name.length > 1 && name.length < 48 && !/\d{3,}|^(css|sc|jsx|emotion|svelte)-|^_|(?=[a-z]*\d)[a-z0-9]{8,}/i.test(name);
  const count = (selector) => { try { return document.querySelectorAll(selector).length; } catch { return 0; } };
  const describe = (node) => {
    if (node.id && steady(node.id)) return `#${CSS.escape(node.id)}`;
    const names = [...node.classList].filter(steady).slice(0, 4).map((name) => `.${CSS.escape(name)}`);
    return CSS.escape(node.localName) + names.join('');
  };
  const exactly = (target) => {
    let path = '';
    for (let node = target; node && node !== document.documentElement; node = node.parentElement) {
      const family = [...(node.parentElement?.children ?? [])];
      let step = describe(node);
      if (family.some((other) => other !== node && other.matches(step))) {
        step += `:nth-of-type(${family.filter((other) => other.localName === node.localName).indexOf(node) + 1})`;
      }
      path = path ? `${step} > ${path}` : step;
      if (count(path) === 1) return path;
    }
    return path;
  };
  const similar = (target) => {
    const selector = describe(target);
    const found = selector.includes('.') ? count(selector) : 0;
    return found > 1 && found <= 300 ? { selector, found } : null;
  };

  const usable = (node) => node && node !== host && node !== document.body && node !== document.documentElement && node.isConnected;
  const under = (x, y) => {
    let node = document.elementsFromPoint(x, y).find(usable) ?? null;
    const inside = [];
    if (node?.ownerSVGElement) node = node.closest('svg:not(svg svg)') ?? node.ownerSVGElement;
    while (node && !(node.localName in KINDS) && getComputedStyle(node).display.startsWith('inline') && usable(node.parentElement)) {
      inside.push(node);
      node = node.parentElement;
    }
    return { node, inside };
  };

  const outline = (node) => {
    const box = usable(node) ? node.getBoundingClientRect() : null;
    mark.classList.toggle('on', Boolean(box?.width && box?.height));
    if (!box) return;
    mark.style.transform = `translate(${box.left - 4}px, ${box.top - 4}px)`;
    mark.style.width = `${box.width + 8}px`;
    mark.style.height = `${box.height + 8}px`;
    bar.classList.toggle('up', box.bottom > innerHeight - 130 && box.top > 150);
  };

  const show = () => {
    const picking = !chosen;
    const twins = picking ? null : similar(chosen);
    for (const node of [more, less, block]) node.hidden = picking;
    undo.hidden = !picking || !last;
    showAll.hidden = !picking || Boolean(last) || !hiddenBefore;
    showAll.textContent = hiddenBefore === 1 ? 'Show the hidden one' : `Show ${hiddenBefore} hidden again`;
    alikeLabel.hidden = !twins;
    cancel.textContent = last ? 'Done' : 'Cancel';
    if (picking) {
      title.textContent = last ? 'Blocked' : 'Block an element';
      hint.textContent = last ? `Kite keeps it hidden on ${location.hostname}. ${touch ? 'Tap' : 'Click'} something else to block more.` : touch ? 'Tap anything on this page.' : 'Point at anything on this page and click it.';
      return;
    }
    const box = chosen.getBoundingClientRect();
    const large = box.width * Math.min(box.height, innerHeight) > innerWidth * innerHeight * 0.7;
    title.textContent = `${KINDS[chosen.localName] ?? 'Part of the page'}, ${Math.round(box.width)} × ${Math.round(box.height)}`;
    hint.textContent = large ? 'This is most of the page. Choose Smaller to pick less.' : 'Is the right part marked?';
    if (twins) alikeText.textContent = `All ${twins.found} like it`;
    more.disabled = !usable(chosen.parentElement);
    less.disabled = !below.length;
    outline(chosen);
  };

  const chooseAt = (x, y) => {
    const { node, inside } = under(x, y);
    choose(node, inside);
  };
  const choose = (node, trail = []) => {
    if (!usable(node)) return;
    chosen = node;
    below = trail;
    alike.checked = false;
    show();
    block.focus({ preventScroll: true });
  };
  const grow = () => usable(chosen?.parentElement) && choose(chosen.parentElement, [...below, chosen]);
  const shrink = () => below.length && choose(below.at(-1), below.slice(0, -1));

  const stopFading = (motions) => motions.forEach((motion) => motion.cancel());
  const hide = async () => {
    if (!chosen) return;
    const twins = alike.checked ? similar(chosen) : null;
    const selector = twins ? twins.selector : exactly(chosen);
    const targets = twins ? [...document.querySelectorAll(selector)] : [chosen];
    chosen = null;
    below = [];
    mark.classList.remove('on');
    if (!calm) {
      fading = targets.slice(0, 40).map((node) => node.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], { duration: 180, easing: 'ease-out', fill: 'forwards' }));
      setTimeout(stopFading, 1500, fading);
      await Promise.allSettled(fading.map((motion) => motion.finished));
    }
    last = selector;
    answers.push({ block: selector });
    show();
  };

  const bringBack = () => {
    if (!last) return;
    answers.push({ show: last });
    stopFading(fading);
    last = null;
    show();
  };

  const bringAllBack = () => {
    answers.push({ showAll: true });
    hiddenBefore = 0;
    show();
  };

  const keys = (event) => {
    if (!event.isTrusted) return;
    const act = { Escape: () => (chosen ? (chosen = null, mark.classList.remove('on'), show()) : close()), ArrowUp: grow, ArrowDown: shrink }[event.key];
    if (!act) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    act();
  };
  const follow = () => chosen && outline(chosen);

  const close = () => {
    if (!open) return;
    open = false;
    removeEventListener('keydown', keys, true);
    removeEventListener('scroll', follow, true);
    removeEventListener('resize', follow);
    host.remove();
  };

  cover.addEventListener('pointermove', (event) => { if (!chosen) outline(under(event.clientX, event.clientY).node); });
  cover.addEventListener('click', (event) => {
    if (!event.isTrusted) return;
    chooseAt(event.clientX, event.clientY);
  });
  addEventListener('keydown', keys, true);
  addEventListener('scroll', follow, true);
  addEventListener('resize', follow);

  host.popover = 'manual';
  document.documentElement.append(host);
  host.showPopover();
  show();
  if (place) chooseAt(place.x * innerWidth, place.y * innerHeight);

  globalThis.kitePicker = { close, take: () => answers.shift() ?? { open } };
})
