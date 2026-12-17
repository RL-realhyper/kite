import { DEFAULT_PREFS, type PrefValue, type Prefs } from './prefs.ts';

const FORMAT = 'kite-settings';
const MAX_LENGTH = 256 * 1024;

export const writeSetup = (prefs: Prefs): string => JSON.stringify({ format: FORMAT, version: 1, prefs }, null, 2);

const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= 500;

function fits(value: unknown, like: PrefValue): value is PrefValue {
  if (Array.isArray(like)) return Array.isArray(value) && value.length <= 500 && value.every(isText);
  if (typeof like === 'string') return isText(value);
  if (typeof like === 'number') return typeof value === 'number' && Number.isFinite(value);
  return typeof value === typeof like;
}

export function readSetup(text: string): [string, PrefValue][] {
  if (text.length > MAX_LENGTH) throw new Error('too large');
  const data = JSON.parse(text) as { format?: unknown; prefs?: unknown };
  if (data?.format !== FORMAT || typeof data.prefs !== 'object' || data.prefs === null) throw new Error('not a setup file');
  return Object.entries(data.prefs).filter((entry): entry is [string, PrefValue] => Object.hasOwn(DEFAULT_PREFS, entry[0]) && fits(entry[1], DEFAULT_PREFS[entry[0]]));
}
