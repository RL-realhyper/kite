export interface KiteProfile { id: string; name: string; color: string; here: boolean }
export interface Profiles { items: KiteProfile[]; canAdd: boolean }

export const PROFILE_COLORS = ['#2F6BFF', '#6FB1FF', '#7C5CFF', '#E0579B', '#F2994A', '#2DA37A', '#0E9AA7', '#0E1A33'];
export const LONGEST_NAME = 40;

export const initial = (name: string): string => [...name.trim()][0]?.toUpperCase() ?? '?';

export function nameTaken(profiles: Profiles, name: string): boolean {
  const wanted = name.trim().toLowerCase();
  return profiles.items.some((item) => item.name.trim().toLowerCase() === wanted);
}

export function freshColor(profiles: Profiles): string {
  const used = new Set(profiles.items.map((item) => item.color.toUpperCase()));
  return PROFILE_COLORS.find((color) => !used.has(color)) ?? PROFILE_COLORS[profiles.items.length % PROFILE_COLORS.length];
}
