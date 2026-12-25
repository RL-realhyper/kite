import { t } from './i18n';
import { sendMessage } from './native-prefs';

const KEY = 'kite.page-window';

function openedAsWindow(): boolean {
  try {
    if (new URLSearchParams(location.search).has('panel')) sessionStorage.setItem(KEY, '1');
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

const tell = (word: string) => sendMessage('kiteOpenAndroidSettings', word);

export const inPageWindow = openedAsWindow();

export const closePage = (): void => tell('leave');

export function openAsTab(address: string): void {
  const place = new URL(address, location.href);
  if (place.protocol === location.protocol) place.search = '';
  tell(`tab:${place.href}`);
}

export function leavePage(): void {
  const { navigation } = window as unknown as { navigation?: { canGoBack: boolean } };
  if (navigation?.canGoBack) history.back();
  else closePage();
}

export function showBackArrow(place: 'beside' | 'above' = 'beside'): void {
  if (!inPageWindow || document.querySelector('.page-back')) return;
  document.documentElement.dataset.pageWindow = place;
  const button = document.createElement('button');
  button.className = 'page-back';
  button.setAttribute('aria-label', t('Back'));
  const arrow = document.createElement('kite-icon');
  arrow.setAttribute('name', 'back');
  arrow.setAttribute('size', '22');
  button.append(arrow);
  button.addEventListener('click', leavePage);
  document.body.prepend(button);
}

if (inPageWindow) {
  addEventListener('click', (event) => {
    const link = event.composedPath().find((part): part is HTMLAnchorElement => part instanceof HTMLAnchorElement);
    if (!link || event.defaultPrevented || !/^https?:/.test(link.href)) return;
    event.preventDefault();
    openAsTab(link.href);
  });
}
