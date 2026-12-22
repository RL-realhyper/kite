export interface Language { code: string; name: string; own: string }

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function findLanguages(all: Language[], words: string, taken: string[]): Language[] {
  const wanted = plain(words.trim());
  return all
    .filter((language) => !taken.includes(language.code))
    .filter((language) => !wanted || [language.name, language.own, language.code].some((text) => plain(text).includes(wanted)))
    .sort((a, b) => Number(plain(b.name).startsWith(wanted)) - Number(plain(a.name).startsWith(wanted)) || a.name.localeCompare(b.name));
}

export function moved(list: string[], from: number, by: number): string[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(from + by, 0, item);
  return next;
}
