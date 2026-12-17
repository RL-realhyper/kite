export const LANGUAGES = [
  { id: 'de', code: 'de', english: 'German', name: 'Deutsch' },
  { id: 'es', code: 'es', english: 'Spanish', name: 'Español' },
  { id: 'fr', code: 'fr', english: 'French', name: 'Français' },
  { id: 'pt-br', code: 'pt-BR', english: 'Brazilian Portuguese', name: 'Português (Brasil)' },
  { id: 'it', code: 'it', english: 'Italian', name: 'Italiano' },
  { id: 'nl', code: 'nl', english: 'Dutch', name: 'Nederlands' },
  { id: 'pl', code: 'pl', english: 'Polish', name: 'Polski' },
  { id: 'tr', code: 'tr', english: 'Turkish', name: 'Türkçe' },
  { id: 'ja', code: 'ja', english: 'Japanese', name: '日本語', script: 'Hiragana' },
  { id: 'zh', code: 'zh-Hans', english: 'Chinese (Simplified)', name: '简体中文', script: 'Han' },
  { id: 'ko', code: 'ko', english: 'Korean', name: '한국어', script: 'Hangul' },
  { id: 'uk', code: 'uk', english: 'Ukrainian', name: 'Українська', script: 'Cyrillic' },
  { id: 'id', code: 'id', english: 'Indonesian', name: 'Bahasa Indonesia' },
  { id: 'vi', code: 'vi', english: 'Vietnamese', name: 'Tiếng Việt' },
  { id: 'hi', code: 'hi', english: 'Hindi', name: 'हिन्दी', script: 'Devanagari' },
  { id: 'cs', code: 'cs', english: 'Czech', name: 'Čeština' },
  { id: 'sv', code: 'sv', english: 'Swedish', name: 'Svenska' },
  { id: 'ro', code: 'ro', english: 'Romanian', name: 'Română' },
  { id: 'ru', code: 'ru', english: 'Russian', name: 'Русский', script: 'Cyrillic' },
  { id: 'da', code: 'da', english: 'Danish', name: 'Dansk' },
  { id: 'nb', code: 'no', english: 'Norwegian', name: 'Norsk' },
  { id: 'fi', code: 'fi', english: 'Finnish', name: 'Suomi' },
  { id: 'el', code: 'el', english: 'Greek', name: 'Ελληνικά', script: 'Greek' },
  { id: 'hu', code: 'hu', english: 'Hungarian', name: 'Magyar' },
  { id: 'pt', code: 'pt-PT', english: 'European Portuguese', name: 'Português (Portugal)' },
  { id: 'zh-tw', code: 'zh-Hant', english: 'Chinese (Traditional)', name: '繁體中文', script: 'Han' },
  { id: 'th', code: 'th', english: 'Thai', name: 'ไทย', script: 'Thai' },
  { id: 'bg', code: 'bg', english: 'Bulgarian', name: 'Български', script: 'Cyrillic' },
  { id: 'hr', code: 'hr', english: 'Croatian', name: 'Hrvatski' },
  { id: 'sk', code: 'sk', english: 'Slovak', name: 'Slovenčina' },
  { id: 'sl', code: 'sl', english: 'Slovenian', name: 'Slovenščina' },
  { id: 'sr', code: 'sr', english: 'Serbian', name: 'Српски', script: 'Cyrillic' },
  { id: 'lt', code: 'lt', english: 'Lithuanian', name: 'Lietuvių' },
  { id: 'lv', code: 'lv', english: 'Latvian', name: 'Latviešu' },
  { id: 'et', code: 'et', english: 'Estonian', name: 'Eesti' },
  { id: 'ca', code: 'ca', english: 'Catalan', name: 'Català' },
  { id: 'bn', code: 'bn', english: 'Bengali', name: 'বাংলা', script: 'Bengali' },
  { id: 'ta', code: 'ta', english: 'Tamil', name: 'தமிழ்', script: 'Tamil' },
  { id: 'fil', code: 'fil', english: 'Filipino', name: 'Filipino' },
];

export const PROTECTED = ['Kite Nightly', 'Kite Beta', 'Kite', 'Shield', 'Mullvad', 'WireGuard', 'Vane Labs', 'Mullvad VPN AB', 'Mullvad VPN', 'Copy Clean Link', 'Scratchpad'];
const NAMES = new Set([...PROTECTED, 'Chromium', 'Chrome', 'Edge', 'Firefox', 'Safari', 'Brave', 'Windows', 'macOS', 'Linux', 'Android', 'VPN', 'DuckDuckGo', 'Brave Search', 'Startpage', 'Mojeek', 'Google', 'OLED', 'English', 'Beta', 'Nightly', 'Plus Jakarta Sans', 'Atkinson Hyperlegible', 'EasyList', 'EasyPrivacy', 'AdGuard Tracking Protection', 'AdGuard URL Tracking', 'Mullvad DNS', 'Quad9', 'Shadowsocks', 'Peter Lowe’s list', 'AES-GCM', 'Google Chrome', 'Microsoft Edge', 'Mozilla Firefox', 'Sky Walker', 'PDF', 'JSON', 'Markdown', ...LANGUAGES.map(({ name }) => name), 'العربية']);

export function needsTranslation(text) {
  const plain = text.replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, ' ').trim();
  return /\p{L}{2,}/u.test(plain) && !NAMES.has(plain) && !NAMES.has(plain.replace(/^[^\p{L}\d@]+|[^\p{L}\d]+$/gu, '')) && !/^[\w.-]*[/\\][\w./\\-]*$/.test(plain) && !/^[.@#]?[\w-]+\.[\w.-]+$/.test(plain) && !/^@\w+$/.test(plain);
}
