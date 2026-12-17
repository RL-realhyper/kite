export type Dictionary = Record<string, string>;

let dictionary: Dictionary | null = null;

export const currentDictionary = () => dictionary;

export function useDictionary(next: Dictionary | null) {
  dictionary = next;
}

const HOLE = /\{(\d+)\}/g;

export function t(text: string, ...values: (string | number)[]): string {
  const found = dictionary?.[text] ?? text;
  return values.length ? found.replace(HOLE, (whole, index: string) => String(values[Number(index)] ?? whole)) : found;
}

export function phrase(text: string, ...values: unknown[]): unknown[] {
  return (dictionary?.[text] ?? text).split(HOLE).map((part, index) => (index % 2 ? values[Number(part)] : part));
}

export const texts = <T>(values: T): T => values;
