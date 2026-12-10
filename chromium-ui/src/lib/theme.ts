import { accentSet } from './color';
import type { Prefs } from './prefs';

const DENSITY: Record<string, number> = { compact: 0.75, comfortable: 1, spacious: 1.25 };
const CORNERS: Record<string, number> = { soft: 1, crisp: 0.5 };

export type ThemeName = 'day' | 'twilight' | 'high-contrast' | 'oled';

export const isDarkTheme = (theme: string | undefined) => theme === 'twilight' || theme === 'oled';

function resolvedTheme(theme: string): ThemeName {
  if (theme === 'day' || theme === 'twilight' || theme === 'high-contrast' || theme === 'oled') return theme;
  if (theme === 'clock') {
    const hour = new Date().getHours();
    return hour >= 7 && hour < 19 ? 'day' : 'twilight';
  }
  if (matchMedia('(prefers-contrast: more)').matches) return 'high-contrast';
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'twilight' : 'day';
}

export interface AppliedAppearance {
  theme: ThemeName;
  accentAdjusted: boolean;
}

export function applyAppearance(prefs: Prefs, root = document.documentElement): AppliedAppearance {
  const theme = prefs['a11y.forceHighContrast'] ? 'high-contrast' : resolvedTheme(String(prefs['appearance.theme']));
  root.dataset.theme = theme;
  root.style.setProperty('--kite-density', String(DENSITY[String(prefs['appearance.density'])] ?? 1));
  root.style.setProperty('--kite-corner', String(CORNERS[String(prefs['appearance.corners'])] ?? 1));
  root.style.setProperty('--kite-scale', String(Number(prefs['appearance.uiScale']) / 100));
  const motion = String(prefs['appearance.motion']);
  root.dataset.motion = motion === 'system' ? (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full') : motion;
  root.dataset.focusHighlight = String(Boolean(prefs['a11y.focusHighlight']));
  root.dataset.underlineLinks = String(Boolean(prefs['a11y.underlineLinks']));
  root.dataset.readableFont = String(Boolean(prefs['a11y.readableFont']));
  root.dataset.colorFilter = String(prefs['a11y.colorFilter']);
  root.dataset.reduceTransparency = String(Boolean(prefs['a11y.reduceTransparency']));
  let accentAdjusted = false;
  if (theme !== 'high-contrast') {
    const set = accentSet(String(prefs['appearance.accent']), isDarkTheme(theme));
    root.style.setProperty('--kite-ui-accent', set.accent);
    root.style.setProperty('--kite-ui-accent-strong', set.strong);
    root.style.setProperty('--kite-ui-focus', set.focus);
    root.style.setProperty('--kite-ui-on-accent', set.onAccent);
    accentAdjusted = set.adjusted;
  } else {
    for (const p of ['--kite-ui-accent', '--kite-ui-accent-strong', '--kite-ui-focus', '--kite-ui-on-accent']) root.style.removeProperty(p);
  }
  return { theme, accentAdjusted };
}

export function watchSystemAppearance(onChange: () => void): void {
  for (const q of ['(prefers-color-scheme: dark)', '(prefers-contrast: more)', '(prefers-reduced-motion: reduce)']) matchMedia(q).addEventListener('change', onChange);
}
