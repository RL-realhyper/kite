import { inPageWindow, openAsTab } from './page-window';

export const parentOrigin = (): string => (location.origin === 'null' ? '*' : location.origin);

const FORWARDED = new Set(['t', 'n', 'w', 'l', 'j', 'h', 'd', 'p', 'f', ',', '=', '-', '0', 'tab', '1', '2', '3', '4', '5', '6', '7', '8', '9']);

export function openInBrowser(url: string): boolean {
  if (window.parent === window) return false;
  window.parent.postMessage({ type: 'kite-navigate', url }, parentOrigin());
  return true;
}

export function openTab(url: string): void {
  if (inPageWindow) openAsTab(url);
  else if (!openInBrowser(url)) window.open(url, '_blank', 'noopener');
}

export function forwardBrowserShortcuts(): void {
  if (window.parent === window) return;
  addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (!FORWARDED.has(e.key.toLowerCase())) return;
    e.preventDefault();
    window.parent.postMessage({ type: 'kite-key', key: e.key, shift: e.shiftKey }, parentOrigin());
  });
}
