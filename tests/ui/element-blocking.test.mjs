import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const folder = new URL('../../engine/', import.meta.url);
const read = (name) => readFileSync(new URL(name, folder), 'utf8');

function pageWith(adopted = []) {
  class CSSStyleSheet {
    cssRules = [];
    insertRule(rule, index) {
      if (rule.startsWith('!')) throw new SyntaxError('not a selector');
      this.cssRules.splice(index, 0, rule);
    }
    deleteRule(index) { this.cssRules.splice(index, 1); }
  }
  const context = vm.createContext({ CSSStyleSheet, document: { adoptedStyleSheets: adopted } });
  const hide = (parts) => vm.runInContext(`${read('shield/hide.js').trim()}(${JSON.stringify(parts)})`, context);
  return { hide, sheets: () => context.document.adoptedStyleSheets };
}

test('hiding replaces the earlier list, keeps the page’s own styles and skips broken selectors', () => {
  const own = { cssRules: ['p {}'] };
  const page = pageWith([own]);
  assert.equal(page.hide(['.promo', '!broken', '#banner']), 2);
  assert.equal(page.hide(['.promo']), 1);
  assert.equal(page.sheets().length, 2);
  assert.equal(page.sheets()[0], own);
  assert.deepEqual([...page.sheets()[1].cssRules], ['.promo { display: none !important; }']);
  assert.equal(page.hide([]), 0);
});

test('the picker only listens to real clicks and keys', () => {
  const picker = read('shield/picker.js');
  assert.equal(picker.match(/isTrusted/g).length, 3);
  assert.doesNotMatch(picker, /innerHTML|insertAdjacentHTML|fetch\(|XMLHttpRequest|sendBeacon/);
});

test('blocked elements stay on this device and can always be shown again', () => {
  const blocker = read('kite/native/element_blocker.cc');
  const sites = read('kite/webui/kite_sites_handler.cc');
  assert.match(blocker, /find_first_of\("\{\}<;/);
  assert.match(blocker, /ISOLATED_WORLD_ID_CHROME_INTERNAL/);
  for (const name of ['ShowAgain', 'ShowAllAgain']) assert.match(sites, new RegExp(`ElementBlocker::${name}`));
  assert.equal(read('kite_features.py').match(/RegisterDictionaryPref\("kite\.hidden_parts"\)/g).length, 2);
});
