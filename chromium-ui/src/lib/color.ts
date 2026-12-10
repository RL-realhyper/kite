type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value.slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function mix(hex: string, toward: string, amount: number): string {
  const a = hexToRgb(hex);
  const b = hexToRgb(toward);
  return rgbToHex([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amount) as Rgb);
}

export function ensureContrast(color: string, against: string, minimum: number): string {
  if (contrast(color, against) >= minimum) return color;
  const target = luminance(against) > 0.5 ? '#000000' : '#FFFFFF';
  for (let step = 1; step <= 40; step++) {
    const candidate = mix(color, target, step / 40);
    if (contrast(candidate, against) >= minimum) return candidate;
  }
  return target;
}

export interface AccentSet {
  accent: string;
  strong: string;
  focus: string;
  onAccent: string;
  adjusted: boolean;
}

export function accentSet(base: string, dark: boolean): AccentSet {
  const canvas = dark ? '#070B1C' : '#FBFDFF';
  const onAccent = dark ? '#070B1C' : '#FBFDFF';
  const accent = ensureContrast(base, canvas, 3);
  const strong = ensureContrast(accent, onAccent, 4.5);
  return { accent, strong, focus: accent, onAccent, adjusted: accent !== base.toUpperCase() || strong !== accent };
}
