(() => {
  if (globalThis.kiteTranslate) return;

  const SKIPPED = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'CODE', 'PRE', 'KBD', 'SAMP', 'VAR', 'SVG', 'MATH', 'CANVAS', 'IFRAME', 'OBJECT', 'EMBED', 'VIDEO', 'AUDIO', 'INPUT', 'SELECT', 'IMG', 'PICTURE', 'HEAD']);
  const INLINE = new Set(['A', 'ABBR', 'ACRONYM', 'B', 'BDI', 'BDO', 'BIG', 'BR', 'BUTTON', 'CITE', 'CODE', 'DATA', 'DEL', 'DFN', 'EM', 'FONT', 'I', 'IMG', 'INPUT', 'INS', 'KBD', 'LABEL', 'MARK', 'PICTURE', 'Q', 'S', 'SAMP', 'SMALL', 'SPAN', 'STRIKE', 'STRONG', 'SUB', 'SUP', 'SVG', 'TIME', 'TT', 'U', 'VAR', 'WBR']);
  const ATTRIBUTES = ['title', 'placeholder', 'alt', 'aria-label'];
  const LETTER = /\p{L}/u;
  const BATCH = 2400;
  const SCREENS = 2;

  const units = new Map();
  const seen = new WeakSet();
  const waiting = new Set();
  const named = new WeakMap();
  let nextId = 1;
  let direction = 'ltr';
  let language = '';
  let pageLanguage = null;
  let observer = null;

  const tag = (element) => element.tagName.toUpperCase();
  const isLeft = (element) => element.translate === false || element.isContentEditable || element.classList?.contains('notranslate');
  const isAtom = (element) => SKIPPED.has(tag(element)) || tag(element) === 'BR' || tag(element) === 'WBR' || isLeft(element);
  const isInline = (node) => node.nodeType === Node.TEXT_NODE || (node.nodeType === Node.ELEMENT_NODE && INLINE.has(tag(node)) && (isAtom(node) || [...node.childNodes].every((child) => child.nodeType === Node.COMMENT_NODE || isInline(child))));
  const hasLetters = (node) => (node.nodeType === Node.TEXT_NODE ? LETTER.test(node.data) : node.nodeType === Node.ELEMENT_NODE && !isAtom(node) && [...node.childNodes].some(hasLetters));

  function addRun(parent, run) {
    while (run.length && !hasLetters(run[0]) && run[0].nodeType === Node.TEXT_NODE) run.shift();
    while (run.length && !hasLetters(run.at(-1)) && run.at(-1).nodeType === Node.TEXT_NODE) run.pop();
    if (!run.some(hasLetters) || run.some((node) => seen.has(node))) return;
    run.forEach((node) => seen.add(node));
    const id = nextId++;
    units.set(id, { parent, nodes: run });
    waiting.add(id);
  }

  function addAttributes(element) {
    for (const name of ATTRIBUTES) {
      const value = element.getAttribute(name);
      if (!value || !LETTER.test(value) || element.dataset === undefined) continue;
      const known = named.get(element) ?? named.set(element, new Set()).get(element);
      if (known.has(name)) continue;
      known.add(name);
      const id = nextId++;
      units.set(id, { element, name, value, parent: element });
      waiting.add(id);
    }
  }

  function look(element) {
    if (element.nodeType !== Node.ELEMENT_NODE && element.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    if (element.nodeType === Node.ELEMENT_NODE) {
      if (isLeft(element)) return;
      addAttributes(element);
      if (SKIPPED.has(tag(element))) return;
    }
    if (element.shadowRoot) watch(element.shadowRoot);
    let run = [];
    for (const child of [...element.childNodes]) {
      if (child.nodeType === Node.COMMENT_NODE) continue;
      if (isInline(child)) {
        run.push(child);
        if (child.nodeType === Node.ELEMENT_NODE) child.querySelectorAll('[title],[placeholder],[alt],[aria-label]').forEach(addAttributes);
        if (child.nodeType === Node.ELEMENT_NODE) addAttributes(child);
      } else {
        addRun(element, run);
        run = [];
        look(child);
      }
    }
    addRun(element, run);
  }

  function watch(root) {
    observer.observe(root, { childList: true, characterData: true, subtree: true });
    look(root);
  }

  function changed(records) {
    for (const { type, target, addedNodes } of records) {
      if (type === 'characterData') {
        seen.delete(target);
        if (target.parentNode) look(target.parentNode);
      } else if (addedNodes.length) look(target);
    }
  }

  const squeeze = (text) => text.replace(/\s+/g, ' ');

  function write(node, elements) {
    if (node.nodeType === Node.TEXT_NODE) return squeeze(node.data);
    elements.push(node);
    const place = elements.length - 1;
    return isAtom(node) ? [place] : [place, ...[...node.childNodes].filter((child) => child.nodeType !== Node.COMMENT_NODE).map((child) => write(child, elements))];
  }

  function isNear(unit) {
    const box = unit.parent.getBoundingClientRect?.();
    if (!box || (!box.width && !box.height)) return false;
    return box.bottom > -innerHeight && box.top < innerHeight * (1 + SCREENS);
  }

  function next() {
    const batch = [];
    let size = 0;
    for (const id of waiting) {
      if (size > BATCH) break;
      const unit = units.get(id);
      if (!unit.parent.isConnected && !unit.parent.host) { waiting.delete(id); units.delete(id); continue; }
      if (!isNear(unit)) continue;
      waiting.delete(id);
      unit.elements = [];
      const tree = unit.name ? [unit.value] : unit.nodes.map((node) => write(node, unit.elements));
      unit.before = /^\s/.test(tree[0]) ? ' ' : '';
      unit.after = /\s$/.test(tree.at(-1)) ? ' ' : '';
      const text = JSON.stringify(tree);
      size += text.length;
      batch.push(`[${id},${text}]`);
    }
    return batch.length ? `[${batch.join()}]` : '';
  }

  const ownTexts = (nodes) => [...nodes].filter((node) => node.nodeType === Node.TEXT_NODE);

  function remember(unit) {
    unit.texts = new Map();
    unit.children = new Map();
    const save = (node) => {
      if (node.nodeType === Node.TEXT_NODE) unit.texts.set(node, node.data);
      else if (node.nodeType === Node.ELEMENT_NODE && !isAtom(node)) {
        unit.children.set(node, [...node.childNodes]);
        node.childNodes.forEach(save);
      }
    };
    unit.nodes.forEach(save);
  }

  function build(tree, originals, unit, used) {
    const texts = ownTexts(originals);
    const made = tree.map((item) => {
      if (typeof item === 'string') {
        const node = texts.shift() ?? document.createTextNode('');
        node.data = item;
        seen.add(node);
        return node;
      }
      const [place, ...children] = item;
      const original = unit.elements[place];
      if (!original) return document.createTextNode('');
      const element = used.has(original) ? original.cloneNode(false) : original;
      const kept = used.has(original) ? [] : [...original.childNodes];
      used.add(original);
      seen.add(element);
      if (!isAtom(original)) arrange(element, kept, build(children, kept, unit, used));
      return element;
    });
    texts.forEach((node) => { node.data = ''; });
    return [...made, ...texts];
  }

  function arrange(parent, originals, wanted) {
    if (originals.length === wanted.length && originals.every((node, at) => node === wanted[at])) return;
    const comments = originals.filter((node) => node.nodeType === Node.COMMENT_NODE);
    parent.replaceChildren(...comments, ...wanted);
  }

  function place(unit, tree) {
    remember(unit);
    if (typeof tree[0] === 'string') tree[0] = unit.before + tree[0].trimStart(); else if (unit.before) tree.unshift(' ');
    if (typeof tree.at(-1) === 'string') tree[tree.length - 1] = tree.at(-1).trimEnd() + unit.after; else if (unit.after) tree.push(' ');
    const used = new Set();
    const made = build(tree, unit.nodes, unit, used);
    const lost = unit.elements.filter((element) => !used.has(element) && !unit.elements.some((other) => other !== element && other.contains(element) && !used.has(other)));
    const wanted = [...made, ...lost];
    if (wanted.length !== unit.nodes.length || wanted.some((node, at) => node !== unit.nodes[at])) {
      const end = unit.nodes.at(-1).nextSibling;
      for (const node of wanted) unit.parent.insertBefore(node, end);
    }
    unit.made = wanted;
    if (unit.parent.nodeType === Node.ELEMENT_NODE && getComputedStyle(unit.parent).direction !== direction) {
      unit.oldDirection = unit.parent.getAttribute('dir');
      unit.parent.setAttribute('dir', direction);
    }
  }

  function put(answers) {
    for (const [id, tree] of JSON.parse(answers)) {
      const unit = units.get(id);
      if (!unit || !tree) continue;
      if (unit.name) {
        if (unit.element.getAttribute(unit.name) === unit.value) unit.element.setAttribute(unit.name, String(tree[0]).trim());
        unit.done = true;
      } else if (unit.nodes.every((node) => node.parentNode === unit.parent)) {
        place(unit, tree);
        unit.done = true;
      }
    }
    observer.takeRecords();
    if (pageLanguage === null) {
      pageLanguage = document.documentElement.getAttribute('lang') ?? '';
      document.documentElement.setAttribute('lang', language);
    }
    return true;
  }

  function restore(unit) {
    if (unit.name) { unit.element.setAttribute(unit.name, unit.value); return; }
    const end = unit.made.at(-1)?.nextSibling ?? null;
    if (!unit.made.some((node) => node.parentNode === unit.parent)) return;
    for (const node of unit.made) if (!unit.nodes.includes(node) && node.parentNode === unit.parent) node.remove();
    for (const [node, data] of unit.texts) node.data = data;
    for (const [element, children] of unit.children) element.replaceChildren(...children);
    for (const node of unit.nodes) unit.parent.insertBefore(node, end);
    if (unit.oldDirection !== undefined) {
      if (unit.oldDirection === null) unit.parent.removeAttribute('dir'); else unit.parent.setAttribute('dir', unit.oldDirection);
    }
  }

  function revert() {
    observer.disconnect();
    for (const unit of [...units.values()].reverse()) if (unit.done) restore(unit);
    if (pageLanguage) document.documentElement.setAttribute('lang', pageLanguage); else if (pageLanguage === '') document.documentElement.removeAttribute('lang');
    delete globalThis.kiteTranslate;
  }

  function start(target, targetDirection) {
    language = target;
    direction = targetDirection;
    observer = new MutationObserver(changed);
    watch(document.documentElement);
    const title = document.querySelector('title');
    if (title?.firstChild && LETTER.test(title.textContent)) {
      const id = nextId++;
      units.set(id, { parent: { isConnected: true, getBoundingClientRect: () => ({ width: 1, height: 1, top: 0, bottom: 1 }) }, element: { getAttribute: () => document.title, setAttribute: (_, value) => { document.title = value; } }, name: 'title', value: document.title });
      waiting.add(id);
    }
    return true;
  }

  globalThis.kiteTranslate = { start, next, put, revert };
})();
