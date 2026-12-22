import { t } from './i18n';

export function greeting(hour: number) {
  if (hour < 5) return t('Good night');
  if (hour < 12) return t('Good morning');
  if (hour < 18) return t('Good afternoon');
  return t('Good evening');
}
