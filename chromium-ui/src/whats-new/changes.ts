import type { ChangeKind, ChangelogRelease } from '../../../website/src/data/changelog';

export interface Change { kind: ChangeKind; text: string; area: string; areaTitle: string; icon: string }
export interface ChangeDay { date: string; changes: Change[] }
export interface ChangeFilter { kind: ChangeKind | ''; area: string; words: string }

export const KINDS: ChangeKind[] = ['Added', 'Changed', 'Fixed', 'Security'];

const ELSEWHERE = new Set(['builds', 'website']);
const ANDROID_ONLY = /^[^,.:]*\bAndroid\b|\bto Android\.$/;

export const isAndroidOnly = (text: string): boolean => ANDROID_ONLY.test(text);

export function changeDays(release: ChangelogRelease, android: boolean): ChangeDay[] {
  const days = new Map<string, Change[]>();
  for (const { id, title, icon, days: dated } of release.categories) {
    if (ELSEWHERE.has(id)) continue;
    for (const { date, changes } of dated) {
      const found = KINDS.flatMap((kind) => (changes[kind] ?? [])
        .filter((text) => android || !isAndroidOnly(text))
        .map((text) => ({ kind, text, area: id, areaTitle: title, icon })));
      if (found.length) days.set(date, [...(days.get(date) ?? []), ...found]);
    }
  }
  return [...days].map(([date, changes]) => ({ date, changes })).sort((a, b) => b.date.localeCompare(a.date));
}

export function pick(days: ChangeDay[], { kind, area, words }: ChangeFilter): ChangeDay[] {
  const wanted = words.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return days
    .map((day) => ({
      ...day,
      changes: day.changes.filter((change) => (!kind || change.kind === kind) && (!area || change.area === area)
        && wanted.every((word) => `${change.text} ${change.areaTitle}`.toLowerCase().includes(word))),
    }))
    .filter((day) => day.changes.length);
}

export function countKinds(days: ChangeDay[]): Record<ChangeKind, number> {
  const counts: Record<ChangeKind, number> = { Added: 0, Changed: 0, Fixed: 0, Security: 0 };
  for (const day of days) for (const change of day.changes) counts[change.kind] += 1;
  return counts;
}
