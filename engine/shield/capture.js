((look) => {
  const STYLE = `
    :host { all: initial; position: fixed; inset: 0; width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: none; overflow: hidden; z-index: 2147483647;
      --glass: rgba(251, 253, 255, .62); --solid: #fbfdff; --line: rgba(255, 255, 255, .8); --text: #0e1a33; --soft: rgba(14, 26, 51, .7); --accent: #2f6bff; --strong: #2e68f9; --on: #fbfdff; --hover: rgba(230, 224, 255, .7); color-scheme: light; }
    @media (prefers-color-scheme: dark) { :host { --glass: rgba(20, 27, 61, .62); --solid: #141b3d; --line: rgba(245, 247, 255, .18); --text: #f5f7ff; --soft: rgba(245, 247, 255, .7); --strong: #346fff; --on: #070b1c; --hover: rgba(58, 52, 112, .7); color-scheme: dark; }
      :host([data-oled]) { --glass: rgba(12, 15, 27, .62); --solid: #0c0f1b; --line: rgba(169, 200, 255, .2); --text: #e4e7f2; --soft: #9aa1b8; --on: #000; --hover: rgba(26, 33, 66, .7); } }
    * { box-sizing: border-box; font-family: 'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif; }
    [hidden] { display: none !important; }
    .cover { position: absolute; inset: 0; cursor: crosshair; touch-action: none; overflow: hidden; background: rgba(7, 11, 28, .42); animation: dim .22s ease-out; }
    .cover.cut { background: none; }
    .frame { position: absolute; border-radius: 6px; pointer-events: none; box-shadow: 0 0 0 2px var(--accent), 0 0 0 6px color-mix(in srgb, var(--accent) 30%, transparent), 0 0 0 200vmax rgba(7, 11, 28, .42); }
    .size { position: absolute; transform: translateY(calc(-100% - 10px)); padding: 3px 8px; border-radius: 8px; background: var(--solid); color: var(--text); font: 600 12px/1.4 'Geist Mono Variable', 'Geist Mono', ui-monospace, monospace; pointer-events: none; }
    .bar { position: absolute; left: 50%; top: 16px; transform: translateX(-50%); display: flex; align-items: center; gap: 6px; width: max-content; max-width: calc(100vw - 16px); padding: 6px; border-radius: 999px; color: var(--text); background: var(--glass); backdrop-filter: blur(40px) saturate(1.9);
      box-shadow: inset 0 0 0 1px var(--line), 0 16px 40px -14px rgba(7, 11, 28, .55); animation: pop .24s cubic-bezier(.34, 1.3, .64, 1); }
    .hint { padding: 0 10px 0 12px; font-size: 13.5px; color: var(--soft); white-space: nowrap; }
    .done { display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 16px 0 12px; font-size: 13.5px; font-weight: 600; white-space: nowrap; }
    .done svg { color: var(--accent); }
    button { display: inline-flex; align-items: center; gap: 8px; height: 36px; margin: 0; padding: 0 14px 0 12px; border: 0; border-radius: 999px; background: none; color: inherit; font-size: 13.5px; line-height: 1; font-weight: 600; white-space: nowrap; cursor: pointer; transition: background .14s, transform .14s; }
    button.only { width: 36px; padding: 0; justify-content: center; }
    button:hover { background: var(--hover); }
    button.main { background: var(--strong); color: var(--on); }
    button.main:hover { filter: brightness(1.06); }
    button:active { transform: scale(.96); }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    svg { flex: none; width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
    @keyframes dim { from { opacity: 0; } }
    @keyframes pop { from { opacity: 0; transform: translateX(-50%) scale(.94); filter: blur(10px); } }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
    @media (prefers-reduced-transparency: reduce) { .bar { backdrop-filter: none; background: var(--solid); } }
    @media (max-width: 560px) { .bar button:not(.only, .main) span { display: none; } }`;

  const ICONS = {
    text: ['rect:4.5,3.5,15,17,3', 'M8 8.5h8M8 12h8M8 15.5h5'],
    copy: ['rect:8,8,12.5,12.5,3', 'M16 8V6.5a3 3 0 0 0-3-3H6.5a3 3 0 0 0-3 3V13a3 3 0 0 0 3 3H8'],
    save: ['M12 3.5V14', 'M7.5 9.5 12 14l4.5-4.5', 'M4 15.5V17a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1.5'],
    again: ['M19.5 12a7.5 7.5 0 1 1-2.2-5.3', 'M17.5 2.8v4h-4'],
    close: ['M6 6l12 12M18 6 6 18'],
    page: ['M4 9V6.5A2.5 2.5 0 0 1 6.5 4H9m6 0h2.5A2.5 2.5 0 0 1 20 6.5V9m0 6v2.5a2.5 2.5 0 0 1-2.5 2.5H15m-6 0H6.5A2.5 2.5 0 0 1 4 17.5V15'],
    check: ['M5 12.5l4.5 4.5L19 7.5'],
  };

  globalThis.kiteCapture?.close();

  const SVG = 'http://www.w3.org/2000/svg';
  const SMALLEST = 8;
  const LONGEST_TEXT = 500000;
  const answers = [];
  const host = document.createElement('kite-capture');
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLE);
  root.adoptedStyleSheets = [sheet];
  if (look?.oled) host.dataset.oled = '';

  const make = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const icon = (name) => {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    for (const drawing of ICONS[name]) {
      const box = drawing.startsWith('rect:');
      const part = document.createElementNS(SVG, box ? 'rect' : 'path');
      if (box) ['x', 'y', 'width', 'height', 'rx'].forEach((key, index) => part.setAttribute(key, drawing.slice(5).split(',')[index]));
      else part.setAttribute('d', drawing);
      svg.append(part);
    }
    return svg;
  };
  const button = (name, text, act, className = '') => {
    const node = make('button', { type: 'button', className, title: className === 'only' ? text : '', onclick: (event) => event.isTrusted && act() }, icon(name));
    if (className === 'only') node.ariaLabel = text;
    else node.append(make('span', { textContent: text }));
    return node;
  };

  let open = true;
  let start = null;
  let area = null;

  const cover = make('div', { className: 'cover' });
  const frame = make('div', { className: 'frame', hidden: true });
  const size = make('div', { className: 'size', hidden: true });
  let bar = make('div');
  root.append(cover, bar);
  cover.append(frame, size);

  const showBar = (label, ...parts) => {
    const fresh = make('div', { className: 'bar', role: 'toolbar', ariaLabel: label }, ...parts);
    bar.replaceWith(fresh);
    bar = fresh;
    if (!area) return;
    const middle = (area.left + area.right) / 2;
    const half = bar.offsetWidth / 2 + 8;
    bar.style.left = `${Math.max(half, Math.min(middle, innerWidth - half))}px`;
    bar.style.top = `${Math.min(area.bottom + 14, innerHeight - 64)}px`;
  };

  const draw = () => {
    cover.classList.toggle('cut', Boolean(area));
    frame.hidden = !area;
    size.hidden = !area || !start;
    if (!area) return;
    const wide = area.right - area.left;
    const tall = area.bottom - area.top;
    Object.assign(frame.style, { left: `${area.left}px`, top: `${area.top}px`, width: `${wide}px`, height: `${tall}px` });
    Object.assign(size.style, { left: `${area.left}px`, top: `${Math.max(area.top, 34)}px` });
    size.textContent = `${Math.round(wide)} × ${Math.round(tall)}`;
  };

  const ask = () => {
    start = null;
    area = null;
    draw();
    showBar('Screenshot', make('span', { className: 'hint', textContent: look?.phone ? 'Drag over an area' : 'Drag to choose an area' }), button('page', 'Whole page', wholePage), button('close', 'Cancel', close));
  };

  const offer = () => {
    draw();
    const main = button('text', 'Copy text', copyText, 'main');
    showBar('Screenshot actions', main, button('copy', 'Copy image', () => picture('copy')), button('save', 'Save', () => picture('save')), button('again', 'Again', ask), button('close', 'Cancel screenshot', close, 'only'));
    main.focus({ preventScroll: true });
  };

  const wholePage = () => {
    area = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    offer();
  };

  const say = (words, good = true) => {
    cover.hidden = true;
    host.style.pointerEvents = 'none';
    showBar('Screenshot', make('div', { className: 'done', role: 'status' }, icon(good ? 'check' : 'close'), words));
    setTimeout(close, 1700);
  };

  const shown = (node) => node.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const inside = (rect) => {
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    return rect.width > 0 && rect.height > 0 && x >= area.left && x <= area.right && y >= area.top && y <= area.bottom;
  };
  const touches = (rect) => rect.right > area.left && rect.left < area.right && rect.bottom > area.top && rect.top < area.bottom;
  const moved = (rect, x, y) => new DOMRect(rect.left + x, rect.top + y, rect.width, rect.height);

  const readWords = (node, x, y, found) => {
    if (!node.data.trim() || !node.parentElement || !shown(node.parentElement)) return;
    const range = node.ownerDocument.createRange();
    range.selectNodeContents(node);
    if (![...range.getClientRects()].some((rect) => touches(moved(rect, x, y)))) return;
    for (const word of node.data.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const rect = moved(range.getBoundingClientRect(), x, y);
      if (inside(rect)) found.push({ text: word[0], rect });
    }
  };
  const readPage = (from, x, y, found) => {
    for (const child of from.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) { readWords(child, x, y, found); continue; }
      if (child.nodeType !== Node.ELEMENT_NODE || child === host || /^(script|style|noscript|template)$/.test(child.localName)) continue;
      if (child.localName === 'iframe') {
        let page = null;
        try { page = child.contentDocument; } catch { page = null; }
        const rect = child.getBoundingClientRect();
        if (page?.body) readPage(page.body, x + rect.left + child.clientLeft, y + rect.top + child.clientTop, found);
      } else if (/^(input|textarea)$/.test(child.localName)) {
        const rect = moved(child.getBoundingClientRect(), x, y);
        if (child.type !== 'password' && child.value && inside(rect)) found.push({ text: child.value, rect });
      } else {
        if (child.shadowRoot) readPage(child.shadowRoot, x, y, found);
        readPage(child, x, y, found);
      }
    }
  };
  const readArea = () => {
    const found = [];
    readPage(document.body ?? document.documentElement, 0, 0, found);
    const sameLine = (a, b) => Math.abs(a.rect.top - b.rect.top) < b.rect.height * 0.5;
    found.sort((a, b) => (sameLine(a, b) ? a.rect.left - b.rect.left : a.rect.top - b.rect.top));
    const lines = [];
    for (const word of found) {
      if (lines.length && sameLine(lines.at(-1)[0], word)) lines.at(-1).push(word);
      else lines.push([word]);
    }
    return lines.map((line, index) => {
      const above = lines[index - 1]?.[0].rect;
      const apart = above ? (line[0].rect.top - above.bottom > above.height * 0.8 ? '\n\n' : '\n') : '';
      return apart + line.sort((a, b) => a.rect.left - b.rect.left).map((word) => word.text).join(' ');
    }).join('').slice(0, LONGEST_TEXT);
  };

  const copyText = () => {
    const text = readArea();
    if (!text) { say('There’s no text in that area', false); return; }
    answers.push({ text });
    const words = text.split(/\s+/).length;
    say(words === 1 ? 'Copied 1 word' : `Copied ${words} words`);
  };

  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  let using = '';
  const shares = () => {
    const { offsetLeft, offsetTop, width } = visualViewport;
    const [x, y, wide, tall] = look?.phone ? [offsetLeft, offsetTop, width, width] : [0, 0, innerWidth, innerHeight];
    return { left: (area.left - x) / wide, top: (area.top - y) / tall, right: (area.right - x) / wide, bottom: (area.bottom - y) / tall };
  };
  const picture = async (use) => {
    if (using) return;
    using = use;
    host.style.setProperty('display', 'none', 'important');
    for (let frames = 0; frames < 3; frames += 1) await nextFrame();
    answers.push({ picture: use, ...shares() });
  };
  const finish = (worked) => {
    if (!open || !using) return;
    host.style.removeProperty('display');
    if (worked) say(using === 'save' ? 'Screenshot saved' : 'Screenshot copied');
    else say('Kite couldn’t take the screenshot', false);
    using = '';
  };

  const keys = (event) => {
    if (!event.isTrusted || using) return;
    if (event.key === 'Escape') close();
    else if (event.key === 'Enter' && !area && !root.activeElement) wholePage();
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  const close = () => {
    if (!open) return;
    open = false;
    removeEventListener('keydown', keys, true);
    host.remove();
  };

  const place = (event) => ({ x: Math.max(0, Math.min(event.clientX, innerWidth)), y: Math.max(0, Math.min(event.clientY, innerHeight)) });
  cover.addEventListener('pointerdown', (event) => {
    if (!event.isTrusted || event.button !== 0) return;
    start = place(event);
    area = null;
    bar.hidden = true;
    cover.setPointerCapture(event.pointerId);
  });
  cover.addEventListener('pointermove', (event) => {
    if (!start) return;
    const { x, y } = place(event);
    area = { left: Math.min(start.x, x), top: Math.min(start.y, y), right: Math.max(start.x, x), bottom: Math.max(start.y, y) };
    draw();
  });
  const settle = () => {
    if (!start) return;
    start = null;
    if (area && area.right - area.left > SMALLEST && area.bottom - area.top > SMALLEST) offer();
    else ask();
  };
  cover.addEventListener('pointerup', settle);
  cover.addEventListener('pointercancel', settle);
  addEventListener('keydown', keys, true);

  host.popover = 'manual';
  document.documentElement.append(host);
  host.showPopover();
  ask();

  globalThis.kiteCapture = { close, finish, take: () => answers.shift() ?? { open } };
})
