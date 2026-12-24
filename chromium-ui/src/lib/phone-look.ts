import { hasNativeSettings, sendMessage, sendWithPromise } from './native-prefs';
import type { PrefValue, Prefs } from './prefs';

const SAMPLE = 'auto off bottom';
const START = 'phone.';

export const isPhoneLook = (key: string) => key.startsWith(START);

export function readPhoneLook(answer: string): Prefs {
  const [theme, photo, bar] = answer.split(' ');
  const look: Prefs = { 'phone.theme': theme, 'phone.photo': photo === 'on' };
  return bar === 'none' ? look : { ...look, 'phone.bar': bar };
}

export const loadPhoneLook = async () => readPhoneLook(hasNativeSettings() ? await sendWithPromise<string>('kiteAndroidLook') : SAMPLE);

export const savePhoneLook = (key: string, value: PrefValue) => sendMessage('kiteSetAndroidLook', key.slice(START.length), String(value));
