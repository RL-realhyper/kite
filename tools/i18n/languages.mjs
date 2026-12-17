export const LANGUAGES = [
  { id: 'de', deepl: 'DE', name: 'Deutsch' },
  { id: 'es', deepl: 'ES', name: 'Español' },
  { id: 'fr', deepl: 'FR', name: 'Français' },
  { id: 'pt-br', deepl: 'PT-BR', name: 'Português (Brasil)' },
  { id: 'it', deepl: 'IT', name: 'Italiano' },
  { id: 'ja', deepl: 'JA', name: '日本語' },
  { id: 'zh', deepl: 'ZH-HANS', name: '简体中文' },
  { id: 'pl', deepl: 'PL', name: 'Polski' },
  { id: 'tr', deepl: 'TR', name: 'Türkçe' },
  { id: 'nl', deepl: 'NL', name: 'Nederlands' },
  { id: 'ko', deepl: 'KO', name: '한국어' },
  { id: 'uk', deepl: 'UK', name: 'Українська' },
  { id: 'id', deepl: 'ID', name: 'Bahasa Indonesia' },
  { id: 'cs', deepl: 'CS', name: 'Čeština' },
  { id: 'sv', deepl: 'SV', name: 'Svenska' },
  { id: 'ro', deepl: 'RO', name: 'Română' },
  { id: 'ru', deepl: 'RU', name: 'Русский' },
  { id: 'vi', deepl: 'VI', name: 'Tiếng Việt' },
  { id: 'da', deepl: 'DA', name: 'Dansk' },
  { id: 'fi', deepl: 'FI', name: 'Suomi' },
  { id: 'el', deepl: 'EL', name: 'Ελληνικά' },
  { id: 'hu', deepl: 'HU', name: 'Magyar' },
  { id: 'nb', deepl: 'NB', name: 'Norsk' },
];

const PROTECTED = ['Kite Nightly', 'Kite Beta', 'Kite', 'Shield', 'Vane Labs', 'Mullvad VPN AB', 'Mullvad VPN', 'Mullvad', 'WireGuard', 'Copy Clean Link', 'Scratchpad'];
const NAMES = new Set([...PROTECTED, 'Chrome', 'Edge', 'Firefox', 'Safari', 'Brave', 'Windows', 'macOS', 'Linux', 'Android', 'VPN', 'DuckDuckGo', 'Brave Search', 'Startpage', 'Mojeek', 'Google', 'OLED', 'English', 'Beta', 'Nightly']);
const PROTECT = new RegExp(`(?<![\\p{L}<])(?:${PROTECTED.join('|')})(?![\\p{L}])`, 'gu');

export function needsTranslation(text) {
  const plain = text.replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, ' ').trim();
  return /\p{L}{2,}/u.test(plain) && !NAMES.has(plain) && !/^[\w.-]*[/\\][\w./\\-]*$/.test(plain) && !/^[.@#]?[\w-]+\.[\w.-]+$/.test(plain) && !/^@\w+$/.test(plain);
}

export function protect(html) {
  return html.split(/(<[^>]*>)/).map((part) => (part.startsWith('<') ? part : part.replace(PROTECT, '<b translate="no">$&</b>'))).join('');
}

export function unprotect(html) {
  return html.replace(/<b translate="no">([^<]*)<\/b>/g, '$1');
}

export const plainLength = (html) => [...html.replace(/<[^>]*>/g, '')].length;
